"use client";

import { LMS_API_URL } from "@/lib/config";
import { useState, useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { 
    getCertificateOrders, 
    updateCertificateOrderCourses, 
    updateCertificateOrderStatus, 
    deleteCertificateOrder, 
    generateCertificate, 
    getUserCertificatePrintStatus,
    getCertificateDuplicates
} from '@/lib/actions/certificates';
import { getStudentFullInfo, getStudentBalance } from '@/lib/actions/users';
import { getParentCourses, getBatches } from '@/lib/actions/courses';
import type { 
    CertificateOrder, 
    FullStudentData, 
    UserCertificatePrintStatus, 
    GenerateCertificatePayload,
    ParentCourse,
    Batch
} from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { 
    AlertTriangle, CheckCircle, Loader2, XCircle, Search, FileDown, Phone, Home, Mail, User, 
    ListOrdered, Award, Copy, Trash2, Printer, Sparkles, ScrollText, FileText, ExternalLink, 
    Eye, Truck, Check, Clock, PackageCheck, AlertCircle, CopyX
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/hooks/use-toast';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import { parseBatchCodes } from '@/lib/batches';
import Image from 'next/image';
import { format } from 'date-fns';

const CONTENT_PROVIDER_URL = process.env.NEXT_PUBLIC_CONTENT_PROVIDER_URL || 'https://content-provider.pharmacollege.lk';

// Helper badge component for order status (readable in light and dark themes)
const STATUS_STYLES: Record<string, { label: string; className: string; Icon: typeof Clock }> = {
    Pending: { label: 'Pending', className: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30', Icon: Clock },
    Processing: { label: 'Processing', className: 'bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30', Icon: Clock },
    Generated: { label: 'Generated', className: 'bg-purple-500/15 text-purple-700 dark:text-purple-400 border-purple-500/30', Icon: PackageCheck },
    Dispatched: { label: 'Dispatched', className: 'bg-orange-500/15 text-orange-700 dark:text-orange-400 border-orange-500/30', Icon: Truck },
    Completed: { label: 'Completed', className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30', Icon: Check },
    Cancelled: { label: 'Cancelled', className: 'bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30', Icon: XCircle },
};

const normalizeStatus = (status?: string) => {
    const s = (status || 'Pending').trim();
    if (s === 'Delivered') return 'Completed';
    if (s === 'Printed') return 'Generated';
    return STATUS_STYLES[s] ? s : 'Pending';
};

const OrderStatusBadge = ({ status }: { status?: string }) => {
    const { label, className, Icon } = STATUS_STYLES[normalizeStatus(status)];
    return (
        <Badge variant="outline" className={cn('gap-1 font-medium whitespace-nowrap', className)}>
            <Icon className="h-3 w-3" /> {label}
        </Badge>
    );
};

export default function CertificateOrdersPage() {
    const { user } = useAuth();
    const queryClient = useQueryClient();

    const [searchTerm, setSearchTerm] = useState('');
    const [courseFilter, setCourseFilter] = useState('all');
    const [statusFilter, setStatusFilter] = useState('Pending');
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(25);
    const [isExporting, setIsExporting] = useState(false);

    // Selected order for full modal view
    const [selectedOrderDetails, setSelectedOrderDetails] = useState<CertificateOrder | null>(null);
    const [orderToDelete, setOrderToDelete] = useState<CertificateOrder | null>(null);

    // Form state inside modal for status & tracking updates
    const [editStatus, setEditStatus] = useState<string>('Pending');
    const [editCourierService, setEditCourierService] = useState<string>('Pronto');
    const [editTrackingNumber, setEditTrackingNumber] = useState<string>('');

    const [rangeFrom, setRangeFrom] = useState('');
    const [rangeTo, setRangeTo] = useState('');

    // Fetch parent courses for dropdown filter
    const { data: parentCourses } = useQuery<ParentCourse[]>({
        queryKey: ['parentCourses'],
        queryFn: getParentCourses,
        staleTime: 1000 * 60 * 15,
    });

    // Fetch all batch courses
    const { data: batches } = useQuery<Batch[]>({
        queryKey: ['allBatches'],
        queryFn: getBatches,
        staleTime: 1000 * 60 * 15,
    });

    // Fetch certificate orders
    const { data: orders, isLoading: isLoadingOrders, isError, error } = useQuery<CertificateOrder[]>({
        queryKey: ['certificateOrders'],
        queryFn: getCertificateOrders,
        staleTime: 1000 * 60 * 2,
    });

    const courseNameMap = useMemo(() => {
        const map = new Map<string, string>();
        const parentNameById = new Map<string, string>();

        parentCourses?.forEach(course => {
            parentNameById.set(String(course.id), course.course_name);
            map.set(String(course.id), course.course_name);
            if (course.course_code) {
                map.set(course.course_code.trim(), course.course_name);
            }
        });

        batches?.forEach(batch => {
            if (batch.courseCode) {
                const parentName = batch.parent_course_id ? parentNameById.get(String(batch.parent_course_id)) : null;
                map.set(batch.courseCode.trim(), parentName || batch.name);
            }
        });

        // Ensure parent courses always retain their canonical name for numeric ID keys
        parentCourses?.forEach(course => {
            map.set(String(course.id), course.course_name);
        });

        return map;
    }, [parentCourses, batches]);

    const courseCodeMap = useMemo(() => {
        const map = new Map<string, string>();
        const parentCodeById = new Map<string, string>();

        parentCourses?.forEach(course => {
            if (course.course_code) {
                parentCodeById.set(String(course.id), course.course_code.trim());
                map.set(String(course.id), course.course_code.trim());
                map.set(course.course_code.trim(), course.course_code.trim());
            }
        });

        batches?.forEach(batch => {
            const parentCode = batch.parent_course_id ? parentCodeById.get(String(batch.parent_course_id)) : null;
            if (batch.courseCode) {
                map.set(batch.courseCode.trim(), parentCode || batch.courseCode.trim());
            }
        });

        parentCourses?.forEach(course => {
            if (course.course_code) {
                map.set(String(course.id), course.course_code.trim());
            }
        });

        return map;
    }, [parentCourses, batches]);

    // Parent course id for every batch code, to place saved batch_codes next to the right course
    const parentIdByBatchCode = useMemo(() => {
        const map = new Map<string, string>();
        batches?.forEach(b => { if (b.courseCode) map.set(b.courseCode.trim(), String(b.parent_course_id)); });
        return map;
    }, [batches]);

    /** The saved batch for one ordered course id (parent id or batch code), if any. */
    const savedBatchFor = (courseId: string, batchCodes?: string | null) => {
        const id = courseId.trim();
        const saved = Array.from(parseBatchCodes(batchCodes));
        if (saved.includes(id)) return id;
        return saved.filter(code => parentIdByBatchCode.get(code) === id).join(' / ') || null;
    };

    const uniqueCourseOptions = useMemo(() => {
        const seen = new Set<string>();
        const options: { id: string; name: string; courseCode: string }[] = [];
        
        parentCourses?.forEach(course => {
            if (!seen.has(course.course_name)) {
                seen.add(course.course_name);
                options.push({ 
                    id: String(course.id), 
                    name: course.course_name, 
                    courseCode: course.course_code ? course.course_code.trim() : String(course.id) 
                });
            }
        });

        return options;
    }, [parentCourses]);

    // Mutation to update status & tracking
    const updateStatusMutation = useMutation({
        mutationFn: updateCertificateOrderStatus,
        onSuccess: () => {
            toast({ title: "Status Updated", description: "Order status & tracking details saved successfully." });
            queryClient.invalidateQueries({ queryKey: ['certificateOrders'] });
            if (selectedOrderDetails) {
                setSelectedOrderDetails(prev => prev ? {
                    ...prev,
                    certificate_status: editStatus as any,
                    status: editStatus,
                    tracking_number: editTrackingNumber,
                    courier_service: editCourierService
                } : null);
            }
        },
        onError: (err: Error) => {
            toast({ variant: 'destructive', title: 'Update Failed', description: err.message });
        }
    });

    // Mutation to delete order
    const deleteMutation = useMutation({
        mutationFn: (orderId: string) => deleteCertificateOrder(orderId),
        onSuccess: () => {
            toast({ title: 'Order Deleted', description: 'The certificate order has been removed.' });
            queryClient.invalidateQueries({ queryKey: ['certificateOrders'] });
            setOrderToDelete(null);
        },
        onError: (err: Error) => toast({ variant: 'destructive', title: 'Deletion Failed', description: err.message }),
    });

    // Sync form state when modal opens
    useEffect(() => {
        if (selectedOrderDetails) {
            setEditStatus(selectedOrderDetails.certificate_status || selectedOrderDetails.status || 'Pending');
            setEditCourierService(selectedOrderDetails.courier_service || 'Pronto');
            setEditTrackingNumber(selectedOrderDetails.tracking_number || '');
        }
    }, [selectedOrderDetails]);

    // Lazy load student & cert details ONLY when modal opens
    const { data: modalStudentData, isLoading: isLoadingModalStudent } = useQuery({
        queryKey: ['modalStudentInfo', selectedOrderDetails?.created_by],
        queryFn: async () => {
            if (!selectedOrderDetails?.created_by) return null;
            const [studentData, balanceData] = await Promise.all([
                getStudentFullInfo(selectedOrderDetails.created_by).catch(() => null),
                getStudentBalance(selectedOrderDetails.created_by).catch(() => null),
            ]);
            return { studentData, balanceData };
        },
        enabled: !!selectedOrderDetails?.created_by,
        staleTime: 1000 * 60 * 5
    });

    const { data: modalCertStatus, refetch: refetchModalCertStatus } = useQuery<{ certificateStatus: UserCertificatePrintStatus[] }>({
        queryKey: ['modalCertStatus', selectedOrderDetails?.created_by],
        queryFn: () => getUserCertificatePrintStatus(selectedOrderDetails!.created_by),
        enabled: !!selectedOrderDetails?.created_by,
        staleTime: 1000 * 60 * 2
    });

    const generateCertMutation = useMutation({
        mutationFn: (payload: GenerateCertificatePayload) => generateCertificate(payload),
        onSuccess: () => {
            toast({ title: "Certificate Generated", description: "Document record created & status updated to Generated." });
            refetchModalCertStatus();
            if (selectedOrderDetails) {
                setEditStatus('Generated');
                updateStatusMutation.mutate({
                    orderId: selectedOrderDetails.id,
                    status: 'Generated',
                    tracking_number: editTrackingNumber
                });
            }
        },
        onError: (err: Error) => toast({ variant: 'destructive', title: 'Generation Failed', description: err.message })
    });

    const handleSaveStatus = () => {
        if (!selectedOrderDetails) return;

        // Mandatory tracking number validation if status is Dispatched
        if (editStatus === 'Dispatched' && (!editTrackingNumber || editTrackingNumber.trim() === '')) {
            toast({
                variant: 'destructive',
                title: 'Tracking Number Required',
                description: 'A tracking number is mandatory when changing status to Dispatched!'
            });
            return;
        }

        updateStatusMutation.mutate({
            orderId: selectedOrderDetails.id,
            status: editStatus,
            courier_service: editCourierService,
            tracking_number: editTrackingNumber
        });
    };

    const filteredOrders = useMemo(() => {
        if (!orders) return [];
        const lowercasedFilter = searchTerm.toLowerCase();
        
        let result = orders;
        if (lowercasedFilter) {
            result = orders.filter(order =>
                order.created_by.toLowerCase().includes(lowercasedFilter) ||
                (order.name_on_certificate && order.name_on_certificate.toLowerCase().includes(lowercasedFilter)) ||
                String(order.id).toLowerCase().includes(lowercasedFilter) ||
                (order.tracking_number && order.tracking_number.toLowerCase().includes(lowercasedFilter))
            );
        }

        if (courseFilter !== 'all') {
            const matchingCodes = new Set<string>();
            matchingCodes.add(courseFilter);
            
            // Add all batch codes belonging to this parent course filter
            batches?.forEach(b => {
                if (String(b.parent_course_id) === courseFilter) {
                    if (b.courseCode) matchingCodes.add(b.courseCode.trim());
                    if (b.id) matchingCodes.add(String(b.id));
                }
            });

            const selectedOpt = uniqueCourseOptions.find(o => o.id === courseFilter || o.courseCode === courseFilter);
            if (selectedOpt) {
                if (selectedOpt.id) matchingCodes.add(selectedOpt.id);
                if (selectedOpt.courseCode) matchingCodes.add(selectedOpt.courseCode);
            }

            result = result.filter(order => {
                const orderCodes = order.course_code.split(',').map(s => s.trim());
                return orderCodes.some(cCode => matchingCodes.has(cCode));
            });
        }

        if (statusFilter !== 'all') {
            result = result.filter(order => {
                const s = (order.certificate_status || order.status || 'Pending').trim().toLowerCase();
                return s === statusFilter.toLowerCase();
            });
        }

        return [...result].sort((a, b) => parseInt(b.id, 10) - parseInt(a.id, 10));
    }, [orders, searchTerm, courseFilter, statusFilter, uniqueCourseOptions, batches]);

    useEffect(() => { setCurrentPage(1); }, [searchTerm, courseFilter, statusFilter, itemsPerPage]);

    const totalPages = Math.ceil(filteredOrders.length / itemsPerPage);
    const paginatedOrders = useMemo(() => {
        return filteredOrders.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    }, [filteredOrders, currentPage, itemsPerPage]);

    const handleExport = () => {
        if (!filteredOrders.length) return;
        setIsExporting(true);
        try {
            const headers = "Order ID,Student Number,Student Name,Courses,Mobile,Address,City,District,Payment,Status,Tracking Number,Courier Service,Date\n";
            const rows = filteredOrders.map(o => 
                `"${o.id}","${o.created_by}","${o.name_on_certificate || ''}","${o.course_code}","${o.mobile}","${o.address_line1 || ''}","${o.city_id || ''}","${o.district || ''}","${o.payment || '0'}","${o.certificate_status || o.status || 'Pending'}","${o.tracking_number || ''}","${o.courier_service || ''}","${o.created_at}"`
            ).join("\n");
            
            const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.setAttribute('href', url);
            link.setAttribute('download', `Certificate_Orders_${format(new Date(), 'yyyyMMdd')}.csv`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            toast({ title: "Export Successful" });
        } catch {
            toast({ variant: 'destructive', title: "Export Failed" });
        } finally {
            setIsExporting(false);
        }
    };

    const getBulkPrintBaseUrl = () => 'https://admin.pharmacollege.lk/assets/content/lms-management/certification/print-view/courier-list-certificate';
    const getBulkTranscriptPrintBaseUrl = (courseId: string) => {
        if (courseId === '1') return 'https://admin.pharmacollege.lk/assets/content/lms-management/certification/print-view/courier-print-all-transcript';
        return 'https://admin.pharmacollege.lk/assets/content/lms-management/certification/print-view/courier-print-all-transcript-advanced';
    };

    // Order counts per status for the summary cards (one pass over all orders)
    const statusCounts = useMemo(() => {
        const counts: Record<string, number> = { Pending: 0, Generated: 0, Dispatched: 0, Completed: 0 };
        orders?.forEach(o => {
            const s = normalizeStatus(o.certificate_status || o.status);
            if (s in counts) counts[s]++;
        });
        return counts;
    }, [orders]);

    // Duplicate certificate claims that still need action (same query/cache as the duplicates page)
    const { data: duplicates } = useQuery({
        queryKey: ['certificateDuplicates'],
        queryFn: getCertificateDuplicates,
        staleTime: 1000 * 60,
    });
    const duplicatesNeedingAction = duplicates?.filter(d => d.needs_action).length ?? 0;

    if (isLoadingOrders) {
        return (
            <div className="p-4 md:p-8 space-y-6">
                <header>
                    <h1 className="text-3xl font-headline font-semibold">Certificate Orders</h1>
                    <p className="text-muted-foreground">Manage certificate requests, update tracking, and issue documents.</p>
                </header>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-24 w-full" />)}
                </div>
                <Card className="shadow-lg"><CardHeader><Skeleton className="h-8 w-1/3" /></CardHeader><CardContent><Skeleton className="h-64 w-full" /></CardContent></Card>
            </div>
        );
    }

    if (isError) {
        return (
            <div className="p-4 md:p-8 space-y-6">
                <header><h1 className="text-3xl font-headline font-semibold text-destructive">An Error Occurred</h1></header>
                <Card className="border-destructive">
                    <CardHeader><CardTitle className="flex items-center gap-2"><AlertTriangle /> Failed to Load Certificate Orders</CardTitle></CardHeader>
                    <CardContent><p>{(error as Error).message}</p></CardContent>
                </Card>
            </div>
        );
    }

    const bulkEnabled = courseFilter !== 'all';
    const rangeQuery = `${rangeFrom ? `&rangeFrom=${rangeFrom}` : ''}${rangeTo ? `&rangeTo=${rangeTo}` : ''}`;
    const firstRow = filteredOrders.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1;
    const lastRow = Math.min(currentPage * itemsPerPage, filteredOrders.length);

    const statCards = [
        { key: 'Pending', label: 'Pending', Icon: Clock },
        { key: 'Generated', label: 'Generated', Icon: PackageCheck },
        { key: 'Dispatched', label: 'Dispatched', Icon: Truck },
        { key: 'Completed', label: 'Completed', Icon: CheckCircle },
    ] as const;

    return (
        <div className="p-4 md:p-8 space-y-6 pb-20">
            <header className="flex flex-col md:flex-row justify-between md:items-center gap-4">
                <div>
                    <h1 className="text-3xl font-headline font-semibold">Certificate Orders</h1>
                    <p className="text-muted-foreground">Manage certificate requests, update tracking, and issue documents.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button asChild variant="outline">
                        <Link href="/admin/manage/certificate-duplicates">
                            <CopyX className="mr-2 h-4 w-4" /> Duplicates
                            {duplicatesNeedingAction > 0 && (
                                <Badge className="ml-2 h-5 px-1.5 bg-amber-500 hover:bg-amber-500 text-white" title="Duplicates that still need action">
                                    {duplicatesNeedingAction}
                                </Badge>
                            )}
                        </Link>
                    </Button>
                    <Button onClick={handleExport} disabled={isExporting || filteredOrders.length === 0}>
                        {isExporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileDown className="mr-2 h-4 w-4" />}
                        Export CSV
                    </Button>
                </div>
            </header>

            {/* Delete Confirmation Alert */}
            <AlertDialog open={!!orderToDelete} onOpenChange={() => setOrderToDelete(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete this order?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will permanently delete Certificate Order #{orderToDelete?.id}. This cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={deleteMutation.isPending}>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => deleteMutation.mutate(orderToDelete!.id)}
                            disabled={deleteMutation.isPending}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                            {deleteMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Delete Order
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Status summary: click a card to filter */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {statCards.map(({ key, label, Icon }) => (
                    <Card
                        key={key}
                        role="button"
                        tabIndex={0}
                        onClick={() => setStatusFilter(statusFilter === key ? 'all' : key)}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setStatusFilter(statusFilter === key ? 'all' : key); }}
                        className={cn(
                            'cursor-pointer transition-colors hover:bg-muted/40',
                            statusFilter === key && 'border-primary ring-1 ring-primary bg-primary/5'
                        )}
                    >
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium">{label}</CardTitle>
                            <Icon className="w-4 h-4 text-muted-foreground" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">{statusCounts[key].toLocaleString()}</div>
                        </CardContent>
                    </Card>
                ))}
            </section>

            {/* Main Orders Table Card */}
            <Card className="shadow-lg overflow-hidden">
                <CardHeader className="border-b bg-muted/20 space-y-4">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div>
                            <CardTitle>Orders</CardTitle>
                            <CardDescription>
                                {filteredOrders.length.toLocaleString()} {filteredOrders.length === 1 ? 'order' : 'orders'}
                                {statusFilter !== 'all' ? ` · ${statusFilter}` : ''}
                                {bulkEnabled ? ` · ${courseNameMap.get(courseFilter) ?? 'Selected course'}` : ''}
                            </CardDescription>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-[minmax(240px,1fr)_150px_220px] gap-2 w-full lg:w-auto">
                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                <Input
                                    placeholder="Search student, name, order # or tracking"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="pl-10 h-10"
                                />
                            </div>
                            <Select value={statusFilter} onValueChange={setStatusFilter}>
                                <SelectTrigger className="h-10"><SelectValue placeholder="Status" /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Statuses</SelectItem>
                                    <SelectItem value="Pending">Pending</SelectItem>
                                    <SelectItem value="Generated">Generated</SelectItem>
                                    <SelectItem value="Dispatched">Dispatched</SelectItem>
                                    <SelectItem value="Completed">Completed</SelectItem>
                                </SelectContent>
                            </Select>
                            <Select value={courseFilter} onValueChange={setCourseFilter}>
                                <SelectTrigger className="h-10"><SelectValue placeholder="Course" /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Courses</SelectItem>
                                    {uniqueCourseOptions.map((course) => (
                                        <SelectItem key={course.id} value={course.id}>{course.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    {/* Bulk printing: needs a course filter */}
                    <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 rounded-lg border bg-background/60 p-3">
                        <div className="flex flex-wrap items-center gap-3">
                            <div className="flex items-center gap-2 text-sm font-medium">
                                <Printer className="h-4 w-4 text-primary" /> Bulk printing
                            </div>
                            {bulkEnabled ? (
                                <div className="flex items-center gap-2">
                                    <Label htmlFor="rangeFrom" className="text-xs text-muted-foreground">Order ID</Label>
                                    <Input id="rangeFrom" type="number" placeholder="From" className="h-8 w-24 text-xs" value={rangeFrom} onChange={(e) => setRangeFrom(e.target.value)} />
                                    <span className="text-muted-foreground text-xs">to</span>
                                    <Input id="rangeTo" type="number" placeholder="To" className="h-8 w-24 text-xs" value={rangeTo} onChange={(e) => setRangeTo(e.target.value)} aria-label="To order ID" />
                                </div>
                            ) : (
                                <span className="text-xs text-muted-foreground">Choose a course above to print lists, certificates, transcripts and address labels in bulk.</span>
                            )}
                        </div>
                        {bulkEnabled && (
                            <div className="flex flex-wrap gap-2">
                                <Button asChild variant="outline" size="sm" className="h-8">
                                    <a href={`${getBulkPrintBaseUrl()}?courseCode=${courseFilter}&tableMode=1${rangeQuery}`} target="_blank" rel="noopener noreferrer">
                                        <ListOrdered className="mr-1.5 h-3.5 w-3.5" /> List Table
                                    </a>
                                </Button>
                                <Button asChild variant="outline" size="sm" className="h-8">
                                    <a href={`${getBulkPrintBaseUrl()}?courseCode=${courseFilter}&tableMode=0${rangeQuery}`} target="_blank" rel="noopener noreferrer">
                                        <Award className="mr-1.5 h-3.5 w-3.5" /> Certificates
                                    </a>
                                </Button>
                                <Button asChild variant="outline" size="sm" className="h-8">
                                    <a href={`${getBulkTranscriptPrintBaseUrl(courseFilter)}?courseCode=${courseFilter}&tableMode=1${rangeQuery}`} target="_blank" rel="noopener noreferrer">
                                        <ListOrdered className="mr-1.5 h-3.5 w-3.5" /> Transcript Table
                                    </a>
                                </Button>
                                <Button asChild variant="outline" size="sm" className="h-8">
                                    <a href={`${getBulkTranscriptPrintBaseUrl(courseFilter)}?courseCode=${courseFilter}&tableMode=0${rangeQuery}`} target="_blank" rel="noopener noreferrer">
                                        <FileText className="mr-1.5 h-3.5 w-3.5" /> Transcripts
                                    </a>
                                </Button>
                                <Button asChild size="sm" className="h-8">
                                    <Link href={`/print/certificate-address-list?courseCode=${courseFilter}${rangeQuery}`} target="_blank">
                                        <Home className="mr-1.5 h-3.5 w-3.5" /> Address List
                                    </Link>
                                </Button>
                            </div>
                        )}
                    </div>
                </CardHeader>

                <CardContent className="p-0">
                    {paginatedOrders.length === 0 ? (
                        <div className="text-center py-16 text-muted-foreground">
                            <Search className="h-8 w-8 mx-auto mb-3 opacity-40" />
                            <p className="text-sm">No certificate orders match these filters.</p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <Table>
                                <TableHeader className="bg-muted/30">
                                    <TableRow className="hover:bg-transparent">
                                        <TableHead className="w-[90px]">Order</TableHead>
                                        <TableHead>Student</TableHead>
                                        <TableHead>Course(s)</TableHead>
                                        <TableHead className="text-right">Payment</TableHead>
                                        <TableHead>Status</TableHead>
                                        <TableHead>Tracking</TableHead>
                                        <TableHead className="text-right">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {paginatedOrders.map(order => (
                                        <TableRow key={order.id} className="transition-colors hover:bg-muted/30">
                                            <TableCell className="font-mono text-xs font-semibold">
                                                #{order.id}
                                                {order.created_at && (
                                                    <div className="font-sans font-normal text-[11px] text-muted-foreground mt-0.5">
                                                        {format(new Date(order.created_at), 'dd MMM yyyy')}
                                                    </div>
                                                )}
                                            </TableCell>
                                            <TableCell>
                                                <div className="font-mono text-xs font-semibold">{order.created_by}</div>
                                                <div className="text-xs text-muted-foreground max-w-[220px] truncate" title={order.name_on_certificate || undefined}>
                                                    {order.name_on_certificate || 'Name not set'}
                                                </div>
                                            </TableCell>
                                            <TableCell className="min-w-[200px]">
                                                <div className="flex flex-wrap gap-1">
                                                    {order.course_code.split(',').map(id => {
                                                        const batchCode = savedBatchFor(id, order.batch_codes);
                                                        return (
                                                            <Badge key={id} variant="outline" className="font-normal text-[11px] gap-1.5">
                                                                {courseNameMap.get(id.trim()) || `Course ${id}`}
                                                                {batchCode && (
                                                                    <span className="font-mono text-[10px] text-primary" title="Batch saved on this order">{batchCode}</span>
                                                                )}
                                                            </Badge>
                                                        );
                                                    })}
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-right font-mono text-xs whitespace-nowrap">
                                                {parseFloat(order.payment || '0') > 0
                                                    ? `LKR ${parseFloat(order.payment || '0').toLocaleString()}`
                                                    : <span className="text-muted-foreground">Free</span>}
                                            </TableCell>
                                            <TableCell>
                                                <OrderStatusBadge status={order.certificate_status || order.status} />
                                            </TableCell>
                                            <TableCell className="text-xs">
                                                {order.tracking_number ? (
                                                    <div>
                                                        <div className="font-mono font-semibold">{order.tracking_number}</div>
                                                        {order.courier_service && <div className="text-muted-foreground text-[11px]">{order.courier_service}</div>}
                                                    </div>
                                                ) : (
                                                    <span className="text-muted-foreground">—</span>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <div className="flex items-center justify-end gap-1">
                                                    <Button size="sm" className="h-8" onClick={() => setSelectedOrderDetails(order)}>
                                                        <Eye className="h-3.5 w-3.5 mr-1.5" /> View
                                                    </Button>
                                                    <Button variant="outline" size="icon" asChild className="h-8 w-8" title="Print delivery label">
                                                        <a href={`/print/certificate-address-list?courseCode=${order.course_code.split(',')[0].trim()}&rangeFrom=${order.id}&rangeTo=${order.id}`} target="_blank" rel="noopener noreferrer" aria-label="Print delivery label">
                                                            <Printer className="h-3.5 w-3.5" />
                                                        </a>
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                                                        onClick={() => setOrderToDelete(order)}
                                                        title="Delete order"
                                                        aria-label="Delete order"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </Button>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </CardContent>

                {filteredOrders.length > 0 && (
                    <CardFooter className="flex flex-col-reverse sm:flex-row items-center justify-between gap-3 border-t pt-4">
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <span>Showing {firstRow}–{lastRow} of {filteredOrders.length.toLocaleString()}</span>
                            <Select value={String(itemsPerPage)} onValueChange={(val) => setItemsPerPage(Number(val))}>
                                <SelectTrigger className="h-8 w-[110px] text-xs"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="10">10 / page</SelectItem>
                                    <SelectItem value="25">25 / page</SelectItem>
                                    <SelectItem value="50">50 / page</SelectItem>
                                    <SelectItem value="100">100 / page</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        {totalPages > 1 && (
                            <div className="flex items-center gap-2">
                                <Button variant="outline" size="sm" className="h-8" onClick={() => setCurrentPage(p => Math.max(p - 1, 1))} disabled={currentPage === 1}>
                                    Previous
                                </Button>
                                <span className="text-xs text-muted-foreground tabular-nums">Page {currentPage} of {totalPages}</span>
                                <Button variant="outline" size="sm" className="h-8" onClick={() => setCurrentPage(p => Math.min(p + 1, totalPages))} disabled={currentPage === totalPages}>
                                    Next
                                </Button>
                            </div>
                        )}
                    </CardFooter>
                )}
            </Card>

            {/* SINGLE COMPREHENSIVE VIEW ORDER MODAL DIALOG */}
            {selectedOrderDetails && (
                <Dialog open={!!selectedOrderDetails} onOpenChange={(open) => !open && setSelectedOrderDetails(null)}>
                    <DialogContent className="sm:max-w-[780px] shadow-2xl max-h-[90vh] overflow-y-auto">
                        <DialogHeader>
                            <DialogTitle className="text-lg font-bold flex items-center justify-between">
                                <span className="flex items-center gap-2">
                                    <FileText className="h-5 w-5 text-primary"/> Certificate Order #{selectedOrderDetails.id}
                                </span>
                                <OrderStatusBadge status={selectedOrderDetails.certificate_status || selectedOrderDetails.status} />
                            </DialogTitle>
                            <DialogDescription className="text-xs text-muted-foreground">
                                Student Details, Courier Tracking, and Document Generation
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-5 py-2">
                            {/* SECTION 1: Student & Shipping Info */}
                            <Card className="bg-muted/20">
                                <CardHeader className="py-3 px-4 border-b">
                                    <CardTitle className="text-xs uppercase tracking-wider font-bold text-muted-foreground flex items-center gap-1.5">
                                        <User className="h-3.5 w-3.5 text-primary"/> Student & Delivery Address
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                                    <div className="space-y-1.5">
                                        <div>
                                            <span className="text-muted-foreground">Candidate Name:</span>
                                            <p className="font-bold text-sm">{selectedOrderDetails.name_on_certificate || 'N/A'}</p>
                                        </div>
                                        <div>
                                            <span className="text-muted-foreground">Student Index / Username:</span>
                                            <p className="font-mono text-primary font-bold">{selectedOrderDetails.created_by}</p>
                                        </div>
                                        <div>
                                            <span className="text-muted-foreground">Contact Telephone:</span>
                                            <p className="font-mono text-foreground">{selectedOrderDetails.mobile} {selectedOrderDetails.telephone_1 ? `/ ${selectedOrderDetails.telephone_1}` : ''}</p>
                                        </div>
                                    </div>
                                    <div className="space-y-1.5 bg-muted/40 p-3 rounded-md border">
                                        <span className="text-muted-foreground font-bold uppercase text-[10px] flex items-center gap-1">
                                            <Home className="h-3 w-3 text-primary"/> Shipping Address:
                                        </span>
                                        <p className="font-medium text-foreground/90 leading-relaxed">
                                            {selectedOrderDetails.address_line1}
                                            {selectedOrderDetails.address_line2 && <><br/>{selectedOrderDetails.address_line2}</>}
                                            <br/>
                                            <span className="text-foreground font-semibold">{selectedOrderDetails.city_id}, {selectedOrderDetails.district}</span>
                                        </p>
                                        <div className="pt-2 flex justify-end">
                                            <Button asChild variant="outline" size="sm" className="h-7 text-xs">
                                                <a href={`/print/certificate-address-list?courseCode=${selectedOrderDetails.course_code.split(',')[0].trim()}&rangeFrom=${selectedOrderDetails.id}&rangeTo=${selectedOrderDetails.id}`} target="_blank" rel="noopener noreferrer">
                                                    <Printer className="h-3.5 w-3.5 mr-1.5 text-primary"/> Print Delivery Label
                                                </a>
                                            </Button>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>

                            {/* SECTION 2: Order Status & Courier Tracking Update */}
                            <Card className="bg-muted/20">
                                <CardHeader className="py-3 px-4 border-b">
                                    <CardTitle className="text-xs uppercase tracking-wider font-bold text-muted-foreground flex items-center justify-between">
                                        <span className="flex items-center gap-1.5">
                                            <Truck className="h-3.5 w-3.5 text-orange-400"/> Courier & Status Management
                                        </span>
                                        {editStatus === 'Dispatched' && (
                                            <span className="text-[10px] text-amber-700 dark:text-amber-400 font-normal">
                                                * Tracking No. Required
                                            </span>
                                        )}
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="p-4 space-y-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div className="space-y-1">
                                            <Label className="text-[11px] text-muted-foreground">Order Status</Label>
                                            <Select value={editStatus} onValueChange={setEditStatus}>
                                                <SelectTrigger className="h-8 text-xs">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="Pending">Pending</SelectItem>
                                                    <SelectItem value="Generated">Generated</SelectItem>
                                                    <SelectItem value="Dispatched">Dispatched</SelectItem>
                                                    <SelectItem value="Completed">Completed</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>

                                        <div className="space-y-1">
                                            <Label className="text-[11px] text-muted-foreground">Tracking Number {editStatus === 'Dispatched' && <span className="text-destructive">*</span>}</Label>
                                            <Input 
                                                value={editTrackingNumber} 
                                                onChange={(e) => setEditTrackingNumber(e.target.value)}
                                                className="h-8 text-xs font-mono"
                                                placeholder="e.g. WAYBILL-982347"
                                            />
                                        </div>
                                    </div>

                                    <div className="flex justify-end">
                                        <Button 
                                            onClick={handleSaveStatus} 
                                            disabled={updateStatusMutation.isPending}
                                            size="sm"
                                            className="h-8 text-xs font-semibold px-4"
                                        >
                                            {updateStatusMutation.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin"/>}
                                            Update Order Status & Tracking
                                        </Button>
                                    </div>
                                </CardContent>
                            </Card>

                            {/* SECTION 3: Document Issuance & Vector Printing */}
                            <Card className="bg-muted/20">
                                <CardHeader className="py-3 px-4 border-b">
                                    <CardTitle className="text-xs uppercase tracking-wider font-bold text-muted-foreground flex items-center gap-1.5">
                                        <Award className="h-3.5 w-3.5 text-primary"/> Document Issuance & Printing
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="p-4 space-y-3">
                                    {selectedOrderDetails.course_code.split(',').map(courseId => {
                                        const cId = courseId.trim();
                                        const parentCourseCode = courseCodeMap.get(cId) || cId;
                                        const courseName = courseNameMap.get(cId) || `Course ${cId}`;
                                        
                                        const genDoc = modalCertStatus?.certificateStatus?.find(
                                            s => String(s.parent_course_id) === String(cId) || String(s.course_code) === String(cId) || String(s.parent_course_id) === String(parentCourseCode)
                                        );

                                        const enrollmentsList = modalStudentData?.studentData?.studentEnrollments 
                                            ? (Array.isArray(modalStudentData.studentData.studentEnrollments) 
                                                ? modalStudentData.studentData.studentEnrollments 
                                                : Object.values(modalStudentData.studentData.studentEnrollments))
                                            : [];

                                        const courseEnrollment: any = enrollmentsList.find(
                                            (e: any) => String(e.parent_course_id) === String(cId) || String(e.course_code) === String(cId) || String(e.id) === String(cId)
                                        );

                                        const courseBalance = courseEnrollment?.studentBalance !== undefined 
                                            ? Number(courseEnrollment.studentBalance) 
                                            : (modalStudentData?.balanceData?.studentBalance !== undefined ? Number(modalStudentData.balanceData.studentBalance) : 0);

                                        const hasDueBalance = courseBalance > 0;

                                        return (
                                            <div key={cId} className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3 bg-background border rounded-md">
                                                <div>
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <p className="font-bold text-xs">{courseName}</p>
                                                        {genDoc?.certificate_id && (
                                                            <Badge variant="outline" className="text-[10px] font-mono bg-purple-500/15 text-purple-700 dark:text-purple-400 border-purple-500/30 font-bold py-0 px-2">
                                                                Cert ID: #{genDoc.certificate_id}
                                                            </Badge>
                                                        )}
                                                        {isLoadingModalStudent ? (
                                                            <Badge variant="outline" className="text-[10px] font-mono bg-muted text-muted-foreground py-0 px-2 animate-pulse">
                                                                Checking Balance...
                                                            </Badge>
                                                        ) : hasDueBalance ? (
                                                            <Badge variant="destructive" className="text-[10px] font-mono bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30 font-bold py-0 px-2 flex items-center gap-1">
                                                                <AlertCircle className="h-3 w-3" /> Due: LKR {courseBalance.toLocaleString()}
                                                            </Badge>
                                                        ) : (
                                                            <Badge variant="outline" className="text-[10px] font-mono bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 font-bold py-0 px-2 flex items-center gap-1">
                                                                <CheckCircle className="h-3 w-3" /> Paid (LKR 0 Due)
                                                            </Badge>
                                                        )}
                                                    </div>
                                                    <p className="text-[10px] text-muted-foreground font-mono mt-0.5">Course Code / ID: {cId}</p>
                                                </div>

                                                <div className="flex flex-wrap items-center gap-2">
                                                    {genDoc ? (
                                                        <>
                                                            <Button asChild size="sm" className="h-7 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">
                                                                <a 
                                                                    href={`/print/certificate/${genDoc.certificate_id}?doc_type=Certificate&course_code=${encodeURIComponent(genDoc.course_code || selectedOrderDetails.course_code.split(',')[0].trim())}&student_number=${encodeURIComponent(genDoc.student_number || selectedOrderDetails.created_by)}`} 
                                                                    target="_blank" 
                                                                    rel="noopener noreferrer"
                                                                >
                                                                    <Award className="h-3 w-3 mr-1"/> Print Certificate
                                                                </a>
                                                            </Button>
                                                            <Button asChild size="sm" className="h-7 text-[11px] bg-blue-600 hover:bg-blue-700 text-white font-semibold">
                                                                <a 
                                                                    href={`/print/certificate/${genDoc.certificate_id}?doc_type=Transcript&course_code=${encodeURIComponent(genDoc.course_code || selectedOrderDetails.course_code.split(',')[0].trim())}&student_number=${encodeURIComponent(genDoc.student_number || selectedOrderDetails.created_by)}`} 
                                                                    target="_blank" 
                                                                    rel="noopener noreferrer"
                                                                >
                                                                    <FileText className="h-3 w-3 mr-1"/> Print Transcript
                                                                </a>
                                                            </Button>
                                                        </>
                                                    ) : hasDueBalance ? (
                                                        <Button 
                                                            size="sm"
                                                            disabled={true}
                                                            className="h-7 text-[11px] bg-destructive/10 border border-destructive/40 text-destructive font-semibold cursor-not-allowed opacity-80"
                                                            title={`Cannot generate certificate: Student has an outstanding balance of LKR ${courseBalance.toLocaleString()}`}
                                                        >
                                                            <AlertTriangle className="h-3 w-3 mr-1"/>
                                                            Payment Due (LKR {courseBalance.toLocaleString()})
                                                        </Button>
                                                    ) : (
                                                        <Button 
                                                            size="sm"
                                                            disabled={generateCertMutation.isPending || isLoadingModalStudent}
                                                            onClick={() => {
                                                                if (hasDueBalance) {
                                                                    toast({
                                                                        variant: "destructive",
                                                                        title: "Payment Due",
                                                                        description: `Cannot generate certificate. Student has an unpaid balance of LKR ${courseBalance.toLocaleString()} for this course.`
                                                                    });
                                                                    return;
                                                                }
                                                                generateCertMutation.mutate({
                                                                    student_number: selectedOrderDetails.created_by,
                                                                    print_status: "0",
                                                                    print_by: user?.username || "Admin",
                                                                    type: "Online Verification",
                                                                    parentCourseCode: Number(cId) || 0,
                                                                    referenceId: Number(cId) || 0,
                                                                    course_code: String(cId),
                                                                    source: "Manual Generation"
                                                                });
                                                            }}
                                                            className="h-7 text-[11px] font-semibold"
                                                        >
                                                            {generateCertMutation.isPending ? <Loader2 className="h-3 w-3 animate-spin mr-1"/> : <Sparkles className="h-3 w-3 mr-1"/>}
                                                            Generate Certificate Record
                                                        </Button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </CardContent>
                            </Card>

                            {/* SECTION 4: Payment Verification Slip */}
                            {selectedOrderDetails.payment_slip && (
                                <Card className="bg-muted/20">
                                    <CardHeader className="py-3 px-4 border-b">
                                        <CardTitle className="text-xs uppercase tracking-wider font-bold text-muted-foreground flex items-center justify-between">
                                            <span>Payment Receipt Document</span>
                                            <span className="font-mono text-emerald-700 dark:text-emerald-400 font-bold text-sm">
                                                LKR {parseFloat(selectedOrderDetails.payment || '0').toLocaleString()}
                                            </span>
                                        </CardTitle>
                                    </CardHeader>
                                    <CardContent className="p-4">
                                        <div className="relative aspect-[16/9] w-full max-w-sm rounded-lg overflow-hidden border bg-muted mx-auto">
                                            <Image 
                                                src={`${CONTENT_PROVIDER_URL}/content-provider/uploads/certificate-payment-slips/${selectedOrderDetails.payment_slip}`} 
                                                alt="Payment Slip" 
                                                layout="fill" 
                                                objectFit="contain" 
                                            />
                                            <a 
                                                href={`${CONTENT_PROVIDER_URL}/content-provider/uploads/certificate-payment-slips/${selectedOrderDetails.payment_slip}`} 
                                                target="_blank" 
                                                rel="noopener noreferrer" 
                                                className="absolute bottom-2 right-2"
                                            >
                                                <Button size="sm" variant="secondary" className="h-7 text-[11px]">
                                                    <ExternalLink className="h-3 w-3 mr-1"/> View Full Image
                                                </Button>
                                            </a>
                                        </div>
                                    </CardContent>
                                </Card>
                            )}
                        </div>
                    </DialogContent>
                </Dialog>
            )}
        </div>
    );
}
