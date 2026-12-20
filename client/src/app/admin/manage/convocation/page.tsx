
"use client";

import { FinalizeListButton } from '@/components/admin/convocation/FinalizeListButton';
import { useState, useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { 
    getConvocationRegistrations, 
    getPackagesByCeremony,
    deleteConvocationRegistration,
    getConvocationCeremonies,
    getConvocationSlipDownloadUrl,
    downloadConvocationSlipPdf,
} from '@/lib/actions/certificates';
import { getParentCourses } from '@/lib/actions/courses';
import { getStudentFullInfo, getStudentsSummaryBulk } from '@/lib/actions/users';
import { medalSourceMark } from '@/lib/convocation/medal-source';
import type { 
    ConvocationRegistration, 
    ConvocationPackage, 
    ConvocationCeremony,
    ParentCourse, 
    FullStudentData
} from '@/lib/types';
import { parseISO, isValid, format } from 'date-fns';

import { Card, CardContent, CardHeader, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Search, ArrowLeft, ArrowUp, ArrowDown, ChevronsUpDown, Eye, FileDown, Loader2, Banknote, Wallet, Trash2, AlertTriangle, Award, Hash } from 'lucide-react';
import { cn } from '@/lib/utils';
import { bookedBatchesFor } from '@/lib/batches';
import { toast } from '@/hooks/use-toast';
import { AnimatedCounter } from '@/components/ui/animated-counter';
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

// Modular Components
import { RegistrationDetailDialog } from '@/components/admin/convocation/RegistrationDetailDialog';

const ITEMS_PER_PAGE = 25;
// true: one bulk request for names/batches/grades (fast). false: old per-student getStudentFullInfo.
const USE_BULK_STUDENT_SUMMARY = true;

/** Student data for many students, keyed by the student numbers as given. */
const fetchStudentData = async (studentNumbers: string[], chunkSize: number, onProgress?: (done: number) => void): Promise<Map<string, FullStudentData>> => {
    const out = new Map<string, FullStudentData>();
    for (let i = 0; i < studentNumbers.length; i += chunkSize) {
        const chunk = studentNumbers.slice(i, i + chunkSize);
        if (USE_BULK_STUDENT_SUMMARY) {
            const bulk = await getStudentsSummaryBulk(chunk, chunkSize);
            chunk.forEach(sn => {
                const res = bulk.get(sn.trim().toUpperCase());
                if (res) out.set(sn, res as FullStudentData);
            });
        } else {
            const results = await Promise.all(chunk.map(sn => getStudentFullInfo(sn).catch(() => null)));
            results.forEach((res, idx) => { if (res) out.set(chunk[idx], res); });
        }
        onProgress?.(i + chunk.length);
    }
    return out;
};
const PARENT_SEAT_RATE = 750;

export default function ConvocationListPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const ceremonyIdFilter = searchParams.get('ceremonyId');
    const initialPage = parseInt(searchParams.get('page') || '1', 10);

    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [courseFilter, setCourseFilter] = useState('all');
    const [packageFilter, setPackageFilter] = useState('all');
    const [sessionFilter, setSessionFilter] = useState('all');
    const [sortOption, setSortOption] = useState('ref-desc'); // Default to Latest First (Ref Descending)
    const [currentPage, setCurrentPage] = useState(initialPage);
    const [viewingDetails, setViewingDetails] = useState<ConvocationRegistration | null>(null);
    const [isExporting, setIsExporting] = useState(false);
    const [exportProgress, setExportProgress] = useState(0);
    
    // Map to store fetched student enrollment details (including marks)
    const [studentDataMap, setStudentDataMap] = useState<Map<string, FullStudentData>>(new Map());

    const { data: registrations, isLoading, isError, error } = useQuery<ConvocationRegistration[]>({
        queryKey: ['convocationRegistrations', ceremonyIdFilter],
        queryFn: () => getConvocationRegistrations(ceremonyIdFilter || undefined),
        staleTime: 1000 * 60 * 15,
        refetchOnWindowFocus: false,
    });

    const { data: packages, isLoading: isLoadingPackages } = useQuery<ConvocationPackage[]>({
        queryKey: ['convocationPackages', ceremonyIdFilter],
        queryFn: () => getPackagesByCeremony(ceremonyIdFilter || ''),
        staleTime: 1000 * 60 * 15,
        refetchOnWindowFocus: false,
    });
    
    const { data: courses, isLoading: isLoadingCourses } = useQuery<ParentCourse[]>({
        queryKey: ['allParentCourses'],
        queryFn: getParentCourses,
        staleTime: Infinity,
        refetchOnWindowFocus: false,
    });

    const { data: ceremonies, isLoading: isLoadingCeremonies } = useQuery<ConvocationCeremony[]>({
        queryKey: ['convocationCeremonies'],
        queryFn: getConvocationCeremonies,
        staleTime: 1000 * 60 * 15,
        refetchOnWindowFocus: false,
    });

    const queryClient = useQueryClient();
    const [bookingToDelete, setBookingToDelete] = useState<ConvocationRegistration | null>(null);
    const [downloadingId, setDownloadingId] = useState<string | number | null>(null);

    const handleDownloadPdf = async (reg: ConvocationRegistration) => {
        try {
            setDownloadingId(reg.registration_id);
            await downloadConvocationSlipPdf(
                reg.registration_id,
                `Convocation_Admission_${reg.reference_number || reg.registration_id}.pdf`
            );
        } catch (e: any) {
            toast({
                variant: 'destructive',
                title: 'Download Failed',
                description: e.message || 'Could not download Convocation Admission PDF.',
            });
        } finally {
            setDownloadingId(null);
        }
    };

    const deleteBookingMutation = useMutation({
        mutationFn: (registrationId: string | number) => deleteConvocationRegistration(registrationId),
        onSuccess: () => {
            toast({
                title: 'Booking Deleted',
                description: 'The convocation booking has been permanently removed.',
            });
            queryClient.invalidateQueries({ queryKey: ['convocationRegistrations'] });
            setBookingToDelete(null);
        },
        onError: (err: Error) => {
            toast({
                variant: 'destructive',
                title: 'Deletion Failed',
                description: err.message || 'Failed to delete the booking.',
            });
        }
    });

    // Keep the details dialog in sync with updated data when the query refreshes
    useEffect(() => {
        if (viewingDetails && registrations) {
            const updated = registrations.find(r => r.registration_id === viewingDetails.registration_id);
            if (updated) {
                setViewingDetails(updated);
            }
        }
    }, [registrations, viewingDetails]);

    type SortableColumn = 'date' | 'student' | 'ref' | 'ceremony' | 'due' | 'session' | 'course' | 'package' | 'seats';

    const handleSort = (column: SortableColumn) => {
        const isCurrentlySorted = sortOption.startsWith(column);
        const currentDirection = sortOption.split('-')[1];

        if (isCurrentlySorted) {
            const newDirection = currentDirection === 'asc' ? 'desc' : 'asc';
            setSortOption(`${column}-${newDirection}`);
        } else {
            const newDirection = column === 'date' || column === 'ref' ? 'desc' : 'asc';
            setSortOption(`${column}-${newDirection}`);
        }
    };
    
    const SortableHeader = ({ column, label, className }: { column: SortableColumn, label: string, className?: string }) => {
        const isSorted = sortOption.startsWith(column);
        const isAsc = isSorted && sortOption.endsWith('asc');

        return (
            <button 
                onClick={() => handleSort(column)} 
                className={cn("flex items-center gap-1 hover:text-primary transition-colors text-xs font-semibold uppercase tracking-wider", className)}
            >
                {label}
                {isSorted ? (
                    isAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
                ) : (
                    <ChevronsUpDown className="h-3 w-3 opacity-30" />
                )}
            </button>
        );
    };

    const calculateTotalPayable = (reg: ConvocationRegistration) => {
        const pkg = packages?.find(p => String(p.package_id) === String(reg.package_id));
        const packagePrice = pkg ? parseFloat(pkg.price) : 0;
        
        const ceremony = ceremonies?.find(c => String(c.id) === String(reg.convocation_id));
        const parentSeatRate = ceremony?.parent_seat_price ? parseFloat(ceremony.parent_seat_price) : PARENT_SEAT_RATE;
        const refreshTokenRate = ceremony?.refreshment_token_price ? parseFloat(ceremony.refreshment_token_price) : 0;

        const guestSeatsCount = parseInt(String(reg.additional_seats ?? 0), 10) || 0;
        const tokensCount = parseInt(String(reg.refreshment_tokens ?? 0), 10) || 0;

        return packagePrice + (guestSeatsCount * parentSeatRate) + (tokensCount * refreshTokenRate);
    };

    const registrationStats = useMemo(() => {
        if (!registrations || !packages) {
            return { totalBookings: 0, pendingPayments: 0, confirmedPayments: 0, additionalSeats: 0, refreshmentTokens: 0, totalVerified: 0, totalDue: 0, dueCount: 0, partialCount: 0, partialDue: 0 };
        }
        
        const activeRegs = registrations.filter(r => 
            !['rejected', 'canceled'].includes(r.registration_status?.toLowerCase() || '')
        );

        const confirmed = activeRegs.filter(r => {
            const pStatus = r.payment_status?.toLowerCase() || '';
            const rStatus = r.registration_status?.toLowerCase() || '';
            return ['paid', 'approved', 'confirmed'].includes(pStatus) || 
                   ['paid', 'approved', 'confirmed'].includes(rStatus);
        });

        let totalVerified = 0;
        let totalDue = 0;
        let dueCount = 0;
        let partialCount = 0;
        let partialDue = 0;

        activeRegs.forEach(reg => {
            const dueAmount = calculateTotalPayable(reg);
            const paidAmount = parseFloat(reg.payment_amount) || 0;

            totalVerified += paidAmount;
            const balance = Math.max(0, dueAmount - paidAmount);
            totalDue += balance;
            if (balance > 0.005) {
                dueCount++;
                if (paidAmount > 0) { partialCount++; partialDue += balance; }
            }
        });

        return {
            totalBookings: activeRegs.length,
            confirmedPayments: confirmed.length,
            pendingPayments: activeRegs.length - confirmed.length,
            additionalSeats: activeRegs.reduce((acc, reg) => acc + (parseInt(reg.additional_seats, 10) || 0), 0),
            refreshmentTokens: activeRegs.reduce((acc, reg) => acc + (parseInt(reg.refreshment_tokens || '0', 10) || 0), 0),
            totalVerified,
            totalDue,
            dueCount,
            partialCount,
            partialDue
        };
    }, [registrations, packages, ceremonies]);


    const filteredRegistrations = useMemo(() => {
        if (!registrations || !packages) return [];
        const lowercasedSearch = searchTerm.toLowerCase();
        
        const seenHashes = new Set<string>();

        const filtered = registrations.map(reg => {
            const isDuplicate = seenHashes.has(reg.hash_value);
            if (reg.hash_value) seenHashes.add(reg.hash_value);
            
            const dueAmount = calculateTotalPayable(reg);
            
            return { ...reg, isDuplicate, dueAmount };
        })
        .filter(reg => {
            const matchesSearch = lowercasedSearch === '' || 
                (reg.student_number?.toLowerCase() || '').includes(lowercasedSearch) ||
                (reg.name_on_certificate?.toLowerCase() || '').includes(lowercasedSearch) ||
                (reg.reference_number?.toLowerCase() || '').includes(lowercasedSearch);
            
            // 'due' and 'partial' use the same balance rule as the Due Balance card (active bookings only)
            const regPaid = parseFloat(reg.payment_amount) || 0;
            const regBalance = (reg.dueAmount || 0) - regPaid;
            const regActive = !['rejected', 'canceled'].includes(reg.registration_status?.toLowerCase() || '');
            const matchesStatus = statusFilter === 'all'
                || (statusFilter === 'due' && regActive && regBalance > 0.005)
                || (statusFilter === 'partial' && regActive && regBalance > 0.005 && regPaid > 0)
                || (reg.payment_status?.toLowerCase() || '') === statusFilter.toLowerCase();
            const matchesCourse = courseFilter === 'all' || (reg.course_id || '').split(',').some(id => {
                const trimmedId = id.trim();
                const parentCourse = courses?.find(c => String(c.id) === trimmedId);
                return String(trimmedId) === String(courseFilter) || String(parentCourse?.id) === String(courseFilter);
            });
            const matchesPackage = packageFilter === 'all' || String(reg.package_id) === String(packageFilter);
            const matchesSession = sessionFilter === 'all' || String(reg.session) === String(sessionFilter);
            
            return matchesSearch && matchesStatus && matchesCourse && matchesPackage && matchesSession;
        });

        return filtered.sort((a, b) => {
            const getSortableValue = (reg: any, column: SortableColumn) => {
                switch(column) {
                    case 'student': return reg.student_number || '';
                    case 'ref': return parseInt(reg.reference_number || '0', 10);
                    case 'ceremony': return reg.ceremony_number || '';
                    case 'due': return reg.dueAmount || 0;
                    case 'session': return reg.session || '';
                    case 'course': return reg.course_id || '';
                    case 'package': return packages?.find(p => p.package_id === reg.package_id)?.package_name || '';
                    case 'seats': return parseInt(reg.additional_seats || '0', 10);
                    case 'date':
                    default:
                        const date = parseISO(reg.registered_at);
                        return isValid(date) ? date.getTime() : 0;
                }
            }

            const [column, direction] = sortOption.split('-') as [SortableColumn, 'asc' | 'desc'];
            const valA = getSortableValue(a, column);
            const valB = getSortableValue(b, column);

            if (typeof valA === 'string' && typeof valB === 'string') return direction === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
            if (typeof valA === 'number' && typeof valB === 'number') return direction === 'asc' ? (valA - valB) : (valB - valA);
            return 0;
        });

    }, [registrations, packages, ceremonies, searchTerm, statusFilter, courseFilter, packageFilter, sessionFilter, sortOption, courses]);
    
    useEffect(() => {
        const params = new URLSearchParams(searchParams.toString());
        params.set('page', String(currentPage));
        router.push(`?${params.toString()}`, { scroll: false });
    }, [currentPage, router, searchParams]);

    useEffect(() => { 
        setCurrentPage(1); 
    }, [searchTerm, statusFilter, courseFilter, packageFilter, sessionFilter, sortOption]);

    const totalPages = Math.ceil(filteredRegistrations.length / ITEMS_PER_PAGE);
    const paginatedRegistrations = useMemo(() => {
        return filteredRegistrations.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);
    }, [filteredRegistrations, currentPage]);

    const studentNumbersToFetch = useMemo(() => {
        return [...new Set(paginatedRegistrations.map(o => o.student_number).filter(sn => !studentDataMap.has(sn)))];
    }, [paginatedRegistrations, studentDataMap]);

    const { isLoading: isLoadingStudentData } = useQuery({
        queryKey: ['batchStudentDataConvocation', studentNumbersToFetch],
        queryFn: async () => {
            if (studentNumbersToFetch.length === 0) return null;
            const fetched = await fetchStudentData(studentNumbersToFetch, USE_BULK_STUDENT_SUMMARY ? 200 : studentNumbersToFetch.length);
            const newMap = new Map(studentDataMap);
            fetched.forEach((res, sn) => newMap.set(sn, res));
            setStudentDataMap(newMap);
            return newMap;
        },
        enabled: studentNumbersToFetch.length > 0,
        refetchOnWindowFocus: false,
    });
    
    const handleExport = async () => {
        if (!filteredRegistrations.length) return;
        setIsExporting(true);
        setExportProgress(0);

        try {
            const studentNumbers = [...new Set(filteredRegistrations.map(r => r.student_number))];
            const CHUNK_SIZE = USE_BULK_STUDENT_SUMMARY ? 200 : 10;
            const totalSteps = studentNumbers.length;
            const fullDataMap = await fetchStudentData(studentNumbers, CHUNK_SIZE, done =>
                setExportProgress(Math.round((done / totalSteps) * 100))
            );

            const headers = [
                'Ref #',
                'Ceremony #',
                'Student ID',
                'Student Name (Profile)',
                'Name on Cert (Booking)',
                'Name on Cert (Profile)',
                'Courses',
                'CPP Avg (%)',
                'ACPP Avg (%)',
                'Package',
                'Session',
                'Seats',
                'Refreshment Tokens',
                'Medal Award',
                'Payment Status',
                'Reg. Status',
                'Total Payable',
                'Total Paid',
                'Due Balance'
            ];

            const rows = filteredRegistrations.map(reg => {
                const studentFullData = fullDataMap.get(reg.student_number);
                
                const cppEnrollment = studentFullData?.studentEnrollments ? 
                    Object.values(studentFullData.studentEnrollments).find(e => String(e.parent_course_id) === "1") : null;
                const acppEnrollment = studentFullData?.studentEnrollments ? 
                    Object.values(studentFullData.studentEnrollments).find(e => String(e.parent_course_id) === "2") : null;

                const cppAvg = cppEnrollment ? `${parseFloat(cppEnrollment.assignment_grades.average_grade).toFixed(2)}%` : 'N/A';
                const acppAvg = acppEnrollment ? `${parseFloat(acppEnrollment.assignment_grades.average_grade).toFixed(2)}%` : 'N/A';

                const courseNames = (reg.course_id || '').split(',').map(id => {
                    const trimmedId = id.trim();
                    if (!trimmedId) return '';
                    const studentEnrollmentsList = studentFullData?.studentEnrollments ? Object.values(studentFullData.studentEnrollments) : [];
                    // Saved batch first; enrollment lookup only for old bookings without one
                    const booked = bookedBatchesFor(studentEnrollmentsList, trimmedId, reg.batch_codes);
                    const matched = booked.list[0];
                    const parentCourse = courses?.find(c => String(c.id) === trimmedId);
                    const cName = matched?.parent_course_name || parentCourse?.course_name || `ID: ${trimmedId}`;
                    const codes = booked.list.map(e => e.course_code).filter(Boolean).join('/');
                    return codes ? `${cName} (${codes}${booked.ambiguous ? ' - batch not confirmed' : ''})` : cName;
                }).filter(Boolean).join('; ');

                const paidAmount = parseFloat(reg.payment_amount) || 0;
                const due = (reg.dueAmount || 0) - paidAmount;
                const packageName = packages?.find(p => String(p.package_id) === String(reg.package_id))?.package_name || reg.package_id;

                return [
                    reg.reference_number,
                    reg.ceremony_number || 'N/A',
                    reg.student_number,
                    studentFullData?.studentInfo.full_name || 'N/A',
                    reg.name_on_certificate || 'N/A',
                    studentFullData?.studentInfo.name_on_certificate || 'N/A',
                    courseNames,
                    cppAvg,
                    acppAvg,
                    packageName,
                    reg.session,
                    reg.additional_seats,
                    reg.refreshment_tokens || '0',
                    (reg.course_medals && reg.course_medals.length > 0)
                        ? Object.entries(reg.course_medals.reduce<Record<string, string[]>>((acc, cm) => {
                            (acc[cm.course_code] ||= []).push(cm.name || `Medal ${cm.medal_type_id}`);
                            return acc;
                        }, {})).map(([code, names]) => `${code}: ${names.join(', ')}`).join('; ')
                        : (reg.medal_name || 'None'),
                    reg.payment_status,
                    reg.registration_status,
                    reg.dueAmount?.toFixed(2),
                    paidAmount.toFixed(2),
                    due.toFixed(2)
                ];
            });

            const csvContent = [
                headers.join(','),
                ...rows.map(row => row.map(val => `"${String(val || '').replace(/"/g, '""')}"`).join(','))
            ].join('\n');

            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.setAttribute('href', url);
            link.setAttribute('download', `Convocation_Report_${format(new Date(), 'yyyyMMdd')}.csv`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            
            toast({ title: "Export Successful", description: "Your report has been downloaded." });
        } catch (err) {
            console.error(err);
            toast({ variant: 'destructive', title: "Export Failed", description: "An error occurred while generating the CSV." });
        } finally {
            setIsExporting(false);
            setExportProgress(0);
        }
    };

    const handlePageInputChange = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
            const pageNum = parseInt(e.currentTarget.value, 10);
            if (!isNaN(pageNum) && pageNum >= 1 && pageNum <= totalPages) {
                setCurrentPage(pageNum);
            } else {
                 toast({
                    variant: 'destructive',
                    title: 'Invalid Page Number',
                    description: `Please enter a number between 1 and ${totalPages}.`
                });
            }
        }
    };

    const getStatusBadge = (status: string) => {
        switch (status.toLowerCase()) {
            case 'pending': return 'bg-yellow-500 text-white';
            case 'partially-paid':
            case 'partially paid': return 'bg-orange-500 text-white';
            case 'paid':
            case 'approved': return 'bg-green-600 text-white';
            case 'confirmed': return 'bg-blue-600 text-white';
            case 'canceled': 
            case 'rejected': return 'bg-destructive';
            default: return 'bg-info';
        }
    };

    if (isError) return <div className="p-8 text-destructive">Error: {(error as Error).message}</div>;

    return (
        <div className="p-4 md:p-8 space-y-6 pb-20">
            <RegistrationDetailDialog
                registration={viewingDetails}
                open={!!viewingDetails}
                onOpenChange={(open) => !open && setViewingDetails(null)}
                packages={packages}
            />

            <AlertDialog open={!!bookingToDelete} onOpenChange={(open) => !open && setBookingToDelete(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-destructive flex items-center gap-2">
                            <AlertTriangle className="h-5 w-5" />
                            Delete Convocation Booking?
                        </AlertDialogTitle>
                        <AlertDialogDescription asChild>
                            <div className="space-y-3 text-sm text-muted-foreground pt-2">
                                <div>
                                    Are you sure you want to delete the booking for{' '}
                                    <strong className="text-foreground">
                                        {bookingToDelete?.name_on_certificate || bookingToDelete?.student_number}
                                    </strong>
                                    {bookingToDelete?.reference_number && (
                                        <> (Ref: <span className="font-mono font-bold text-foreground">#{bookingToDelete.reference_number}</span>)</>
                                    )}?
                                </div>
                                <div className="text-xs text-destructive bg-destructive/10 p-3 rounded-md border border-destructive/20 space-y-1">
                                    <p className="font-bold">⚠️ Warning: This action is permanent and cannot be undone.</p>
                                    <p>This will permanently delete this booking registration from the database and remove the student's assigned ceremony pass.</p>
                                </div>
                            </div>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={deleteBookingMutation.isPending}>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={(e) => {
                                e.preventDefault();
                                if (bookingToDelete) {
                                    deleteBookingMutation.mutate(bookingToDelete.registration_id);
                                }
                            }}
                            disabled={deleteBookingMutation.isPending}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                            {deleteBookingMutation.isPending ? (
                                <>
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    Deleting...
                                </>
                            ) : (
                                <>
                                    <Trash2 className="mr-2 h-4 w-4" />
                                    Delete Booking
                                </>
                            )}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <Dialog open={isExporting && exportProgress > 0} onOpenChange={() => {}}>
                <DialogContent className="sm:max-w-md" hideCloseButton>
                    <DialogHeader>
                        <DialogTitle>Generating CSV Export</DialogTitle>
                        <DialogDescription>
                            Please wait while we hydrate academic performance data for {filteredRegistrations.length} records.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-6 space-y-4">
                        <Progress value={exportProgress} className="h-2" />
                        <p className="text-center text-sm font-medium text-muted-foreground">
                            {exportProgress}% Complete
                        </p>
                    </div>
                </DialogContent>
            </Dialog>

            <header className="flex flex-col md:flex-row justify-between md:items-center gap-4">
                <div>
                    {ceremonyIdFilter && (
                        <Button variant="ghost" onClick={() => router.push('/admin/manage/convocation-ceremonies')} className="-ml-4 h-auto p-1 mb-1">
                            <ArrowLeft className="mr-2 h-4 w-4" /> Back to Ceremonies
                        </Button>
                    )}
                    <h1 className="text-3xl font-headline font-semibold">{ceremonyIdFilter ? "Ceremony Registrations" : "All Convocation Registrations"}</h1>
                    <p className="text-muted-foreground">Manage student registrations and verify bookings.</p>
                </div>
                <div className="flex items-center gap-2">
                    <Button asChild variant="outline" className="shadow-xs">
                        <Link href="/admin/manage/convocation-medal-types">
                            <Award className="mr-2 h-4 w-4 text-amber-500" />
                            Medal Types Master
                        </Link>
                    </Button>
                    <Button asChild variant="outline" className="shadow-xs">
                        <Link href={ceremonyIdFilter ? `/admin/manage/convocation-medals?ceremonyId=${ceremonyIdFilter}` : '/admin/manage/convocation-medals'}>
                            <Award className="mr-2 h-4 w-4 text-amber-500" />
                            Medals
                        </Link>
                    </Button>
                    {ceremonyIdFilter && (
                        <Button asChild variant="outline" className="shadow-xs">
                            <Link href={`/admin/manage/convocation-ceremony-numbers?ceremonyId=${ceremonyIdFilter}`}>
                                <Hash className="mr-2 h-4 w-4 text-primary" />
                                Ceremony Numbers
                            </Link>
                        </Button>
                    )}
                    {ceremonyIdFilter && (
                        <FinalizeListButton
                            convocationId={ceremonyIdFilter}
                            finalizedAt={ceremonies?.find(c => String(c.id) === ceremonyIdFilter)?.list_finalized_at}
                            size="default"
                        />
                    )}
                    <Button onClick={handleExport} disabled={isExporting || filteredRegistrations.length === 0}>
                        {isExporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileDown className="mr-2 h-4 w-4" />}
                        {isExporting ? 'Preparing...' : 'Export to CSV'}
                    </Button>
                </div>
            </header>
            
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <Card className="p-4">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">Total Bookings</span>
                        <span className="text-xl font-bold"><AnimatedCounter value={registrationStats.totalBookings} /></span>
                    </div>
                </Card>
                <Card className="p-4">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">Confirmed</span>
                        <span className="text-xl font-bold text-green-600"><AnimatedCounter value={registrationStats.confirmedPayments} /></span>
                    </div>
                </Card>
                <Card className="p-4">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">Pending</span>
                        <span className="text-xl font-bold text-yellow-600"><AnimatedCounter value={registrationStats.pendingPayments} /></span>
                    </div>
                </Card>
                <Card className="p-4">
                    <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                            <div className="text-center">
                                <div className="text-lg font-bold"><AnimatedCounter value={registrationStats.additionalSeats} /></div>
                                <div className="text-[10px] text-muted-foreground">Seats</div>
                            </div>
                            <div className="h-6 w-px bg-border" />
                            <div className="text-center">
                                <div className="text-lg font-bold"><AnimatedCounter value={registrationStats.refreshmentTokens} /></div>
                                <div className="text-[10px] text-muted-foreground">Tokens</div>
                            </div>
                        </div>
                    </div>
                </Card>
                <Card className="col-span-2 p-4 bg-primary/5 border-primary/20">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <Banknote className="h-4 w-4 text-primary" />
                            <span className="text-xs font-bold text-primary">Verified Revenue</span>
                        </div>
                        <span className="text-lg font-bold text-primary">LKR {registrationStats.totalVerified.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                    </div>
                </Card>
                <Card
                    role="button"
                    tabIndex={0}
                    title="Show bookings with a balance due"
                    onClick={() => setStatusFilter(statusFilter === 'due' ? 'all' : 'due')}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setStatusFilter(statusFilter === 'due' ? 'all' : 'due'); } }}
                    className={cn("col-span-2 p-4 bg-destructive/5 border-destructive/20 cursor-pointer transition-colors hover:bg-destructive/10", statusFilter === 'due' && "ring-2 ring-destructive/50")}
                >
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <Wallet className="h-4 w-4 text-destructive" />
                            <span className="text-xs font-bold text-destructive">Due Balance</span>
                            <span className="text-[11px] text-muted-foreground">{registrationStats.dueCount} bookings</span>
                        </div>
                        <span className="text-lg font-bold text-destructive">LKR {registrationStats.totalDue.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                    </div>
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setStatusFilter(statusFilter === 'partial' ? 'all' : 'partial'); }}
                        className={cn("mt-1 text-[11px] text-muted-foreground hover:text-destructive hover:underline", statusFilter === 'partial' && "text-destructive font-semibold")}
                    >
                        Partially paid: {registrationStats.partialCount} · LKR {registrationStats.partialDue.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </button>
                </Card>
            </section>
            
            <Card className="shadow-lg overflow-hidden">
                <CardHeader className="border-b bg-muted/20 pb-6">
                     <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 pt-4">
                        <div className="relative lg:col-span-1">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input placeholder="Search student info..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-10 h-10"/>
                        </div>
                        <Select value={statusFilter} onValueChange={setStatusFilter}><SelectTrigger className="h-10"><SelectValue placeholder="Status" /></SelectTrigger><SelectContent><SelectItem value="all">All Statuses</SelectItem><SelectItem value="paid">Paid</SelectItem><SelectItem value="pending">Pending</SelectItem><SelectItem value="partial">Partially Paid</SelectItem><SelectItem value="due">Has Balance Due</SelectItem><SelectItem value="rejected">Rejected</SelectItem></SelectContent></Select>
                        <Select value={sessionFilter} onValueChange={setSessionFilter}><SelectTrigger className="h-10"><SelectValue placeholder="Session" /></SelectTrigger><SelectContent><SelectItem value="all">All Sessions</SelectItem><SelectItem value="1">Session 1</SelectItem><SelectItem value="2">Session 2</SelectItem></SelectContent></Select>
                        <Select value={courseFilter} onValueChange={setCourseFilter} disabled={isLoadingCourses}><SelectTrigger className="h-10"><SelectValue placeholder="Course" /></SelectTrigger><SelectContent><SelectItem value="all">All Courses</SelectItem>{courses?.map(c => <SelectItem key={String(c.id)} value={String(c.id)}>{c.course_name}</SelectItem>)}</SelectContent></Select>
                         <Select value={packageFilter} onValueChange={setPackageFilter} disabled={isLoadingPackages}><SelectTrigger className="h-10"><SelectValue placeholder="Package" /></SelectTrigger><SelectContent><SelectItem value="all">All Packages</SelectItem>{packages?.filter(p => !ceremonyIdFilter || String(p.convocation_id) === String(ceremonyIdFilter)).sort((a, b) => (parseFloat(a.price) || 0) - (parseFloat(b.price) || 0)).map(p => <SelectItem key={String(p.package_id)} value={String(p.package_id)}>{p.package_name}</SelectItem>)}</SelectContent></Select>
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    {isLoading || isLoadingPackages || isLoadingCourses ? (
                         <div className="p-6 space-y-2"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>
                    ) : (
                        <div className="w-full overflow-x-auto">
                            <Table>
                                <TableHeader className="bg-muted/10">
                                    <TableRow className="hover:bg-transparent">
                                        <TableHead className="w-[180px]"><SortableHeader column="ref" label="Ref #" /></TableHead>
                                        <TableHead className="w-[220px]">Student Info</TableHead>
                                        <TableHead className="min-w-[200px]">Booking Details</TableHead>
                                        <TableHead className="w-[130px] text-center">Grades</TableHead>
                                        <TableHead className="w-[150px]">Status</TableHead>
                                        <TableHead className="w-[180px] text-right"><SortableHeader column="due" label="Payment Details" className="justify-end" /></TableHead>
                                        <TableHead className="w-[100px] text-right pr-6">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {paginatedRegistrations.length > 0 ? paginatedRegistrations.map((reg) => {
                                        const paidAmount = parseFloat(reg.payment_amount) || 0;
                                        const due = (reg.dueAmount || 0) - paidAmount;
                                        const regPkg = packages?.find(p => String(p.package_id) === String(reg.package_id));
                                        const packageName = regPkg?.package_name || `ID: ${reg.package_id}`;

                                        const studentFullData = studentDataMap.get(reg.student_number);
                                        const cppEnrollment = studentFullData?.studentEnrollments ? 
                                            Object.values(studentFullData.studentEnrollments).find(e => String(e.parent_course_id) === "1") : null;
                                        const acppEnrollment = studentFullData?.studentEnrollments ? 
                                            Object.values(studentFullData.studentEnrollments).find(e => String(e.parent_course_id) === "2") : null;

                                        return (
                                        <TableRow key={reg.registration_id} className={cn("text-xs transition-colors hover:bg-muted/30", reg.isDuplicate && "bg-destructive/5 hover:bg-destructive/10")}>
                                            <TableCell className="py-3 align-top">
                                                <div className="font-mono font-bold text-sm">#{reg.reference_number}</div>
                                                <div className="text-[9px] text-muted-foreground pt-1">Ceremony: {reg.ceremony_number || 'N/A'}</div>
                                            </TableCell>
                                            <TableCell className="py-3 align-top">
                                                <div className="space-y-1">
                                                    <div className="font-semibold text-sm text-primary">{reg.student_number}</div>
                                                    <div className="text-[10px] font-medium uppercase tracking-tighter truncate max-w-[180px]">{reg.name_on_certificate || 'N/A'}</div>
                                                </div>
                                            </TableCell>
                                            <TableCell className="py-3 align-top">
                                                <div className="space-y-2">
                                                    <div className="flex flex-col gap-1.5">
                                                        {(() => { const shownBatchCodes = new Set<string>(); return Array.from(new Set((reg.course_id || '').split(',').map(s => s.trim()).filter(Boolean))).map((id, idIdx) => {
                                                            const trimmedId = id.trim();
                                                            if (!trimmedId) return null;
                                                            const studentEnrollmentsList = studentFullData?.studentEnrollments ? Object.values(studentFullData.studentEnrollments) : [];
                                                            // Saved batch (batch_codes) first; old bookings without one fall back to the student's enrollments
                                                            const booked = bookedBatchesFor(studentEnrollmentsList, trimmedId, reg.batch_codes);
                                                            const matchedList = booked.list;
                                                            const parentCourse = courses?.find(c => String(c.id) === trimmedId);
                                                            const savedMedals = (reg.course_medals || []).filter(cm => String(cm.course_id) === trimmedId);
                                                            // Batches known from enrollments, plus any batch that only appears in saved medals
                                                            const batches: { code?: string; name?: string; courseName?: string }[] = matchedList.length > 0
                                                                ? matchedList.map(m => ({ code: m.course_code, name: m.batch_name, courseName: m.parent_course_name }))
                                                                : [{}];
                                                            savedMedals.forEach(cm => {
                                                                if (matchedList.length > 0 && !batches.some(b => b.code === cm.course_code)) batches.push({ code: cm.course_code });
                                                            });

                                                            // Same batch can match several booked ids: show it once per booking
                                                            const uniqueBatches = batches.filter(b => {
                                                                if (!b.code) return true;
                                                                if (shownBatchCodes.has(b.code)) return false;
                                                                shownBatchCodes.add(b.code);
                                                                return true;
                                                            });

                                                            return uniqueBatches.map((batch, bIdx) => {
                                                            const courseName = batch.courseName || parentCourse?.course_name || `Course ${trimmedId}`;
                                                            const batchCode = batch.code;
                                                            const batchName = batch.name;
                                                            const batchMedals = batchCode
                                                                ? savedMedals.filter(cm => cm.course_code === batchCode)
                                                                : savedMedals;

                                                            return (
                                                                <div key={`${trimmedId}-${reg.registration_id}-${idIdx}-${bIdx}`} className="text-[11px] leading-tight font-medium text-foreground flex flex-col gap-0.5">
                                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                                        <span className="font-semibold">• {courseName}</span>
                                                                        {batchCode && (
                                                                            <Badge variant="outline" className="text-[9px] font-mono px-1.5 py-0 h-4 bg-primary/5 text-primary border-primary/20" title={booked.fromSaved ? 'Batch saved on this booking' : 'Batch taken from the student\'s enrollments'}>
                                                                                {batchCode}
                                                                            </Badge>
                                                                        )}
                                                                        {booked.ambiguous && bIdx === 0 && (
                                                                            <Badge variant="outline" className="text-[9px] px-1.5 py-0 h-4 bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30" title="No batch is saved on this booking and the student has several batches of this course">
                                                                                Batch not confirmed
                                                                            </Badge>
                                                                        )}
                                                                    </div>
                                                                    {batchName && (
                                                                        <span className="text-[10px] text-muted-foreground pl-2.5 truncate max-w-[240px]" title={batchName}>
                                                                            {batchName}
                                                                        </span>
                                                                    )}
                                                                    {batchMedals.length > 0 && (
                                                                        <div className="flex flex-wrap gap-1 pl-2.5 pt-0.5">
                                                                            {batchMedals.map((cm, mIdx) => (
                                                                                <Badge key={`${cm.medal_type_id}-${mIdx}`} variant="outline" className="h-5 text-[9px] px-1.5 font-bold uppercase bg-amber-50 text-amber-900 border-amber-300 gap-1 inline-flex items-center">
                                                                                    <Award className="h-3 w-3 shrink-0" /> {cm.name || `Medal ${cm.medal_type_id}`}
                                                                                    {medalSourceMark(cm.source) && <span className="font-mono normal-case opacity-70">· {medalSourceMark(cm.source)}</span>}
                                                                                </Badge>
                                                                            ))}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            )
                                                            });
                                                        }); })()}
                                                    </div>
                                                    <div className="flex flex-wrap items-center gap-2 pt-1">
                                                        <span className="text-[10px] font-bold text-green-600 bg-green-50 px-1.5 py-0.5 rounded border border-green-100">Pkg: {packageName}</span>
                                                        <Badge variant="outline" className="h-5 text-[9px] px-2 font-bold uppercase">Sess {reg.session}</Badge>
                                                        {regPkg?.vip_seat && parseInt(regPkg.vip_seat, 10) > 0 && (
                                                            <Badge variant="outline" className="h-5 text-[9px] px-2 font-bold uppercase bg-amber-50 text-amber-800 border-amber-300">VIP: {regPkg.vip_seat}</Badge>
                                                        )}
                                                        {parseInt(reg.additional_seats || '0', 10) > 0 && (
                                                            <Badge variant="outline" className="h-5 text-[9px] px-2 font-bold uppercase">Seats: {reg.additional_seats}</Badge>
                                                        )}
                                                        {parseInt(reg.refreshment_tokens || '0', 10) > 0 && (
                                                            <Badge variant="outline" className="h-5 text-[9px] px-2 font-bold uppercase bg-orange-50 text-orange-700 border-orange-200">Refreshments: {reg.refreshment_tokens}</Badge>
                                                        )}
                                                        {/* Legacy booking-wide medals (only when no per-batch medals exist) */}
                                                        {!(reg.course_medals && reg.course_medals.length > 0) && reg.medal_name && reg.medal_name.split(',').map((mName, i) => (
                                                            <Badge key={i} variant="outline" className="h-5 text-[9px] px-2 font-bold uppercase bg-amber-50 text-amber-900 border-amber-300 gap-1 inline-flex items-center">
                                                                🏅 {mName.trim()}
                                                            </Badge>
                                                        ))}
                                                    </div>
                                                </div>
                                            </TableCell>
                                            <TableCell className="py-3 align-top text-center">
                                                <div className="flex flex-col items-center gap-1">
                                                    {isLoadingStudentData && !studentFullData ? (
                                                        <Skeleton className="h-5 w-16" />
                                                    ) : (
                                                        <>
                                                            {cppEnrollment ? (
                                                                <Badge variant="secondary" className="h-5 px-1.5 text-[10px] font-mono bg-blue-50 text-blue-700 border-blue-200">
                                                                    CPP {parseFloat(cppEnrollment.assignment_grades.average_grade).toFixed(1)}%
                                                                </Badge>
                                                            ) : (
                                                                <span className="text-[10px] text-muted-foreground">CPP --</span>
                                                            )}
                                                            {acppEnrollment ? (
                                                                <Badge variant="secondary" className="h-5 px-1.5 text-[10px] font-mono bg-purple-50 text-purple-700 border-purple-200">
                                                                    ACPP {parseFloat(acppEnrollment.assignment_grades.average_grade).toFixed(1)}%
                                                                </Badge>
                                                            ) : (
                                                                <span className="text-[10px] text-muted-foreground">ACPP --</span>
                                                            )}
                                                        </>
                                                    )}
                                                </div>
                                            </TableCell>
                                            <TableCell className="py-3 align-top">
                                                <div className="flex flex-col items-start gap-1.5 pt-1">
                                                    <Badge className={cn("px-2 py-0.5 h-auto text-[9px] uppercase font-bold w-fit", getStatusBadge(reg.payment_status || 'Pending'))}>{reg.payment_status}</Badge>
                                                    <Badge variant="secondary" className="px-2 py-0.5 h-auto text-[9px] uppercase font-medium w-fit bg-muted text-muted-foreground">{reg.registration_status}</Badge>
                                                </div>
                                            </TableCell>
                                            <TableCell className="py-3 align-top text-right">
                                                <div className="space-y-1">
                                                    <div className="text-[10px] text-muted-foreground font-medium">Total: LKR {(reg.dueAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</div>
                                                    <div className="text-[10px] text-muted-foreground font-medium">Paid: LKR {paidAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</div>
                                                    <div className={cn("font-mono font-bold text-sm pt-1 border-t border-dashed", due > 0 ? "text-destructive" : "text-green-600")}>
                                                        Due: LKR {due.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                                                    </div>
                                                </div>
                                            </TableCell>
                                            <TableCell className="py-3 pr-6 align-top text-right">
                                                <div className="flex items-center justify-end gap-1.5">
                                                    <Button 
                                                        variant="outline" 
                                                        size="sm" 
                                                        onClick={() => setViewingDetails(reg)} 
                                                        className="h-8 px-3 text-[11px] font-semibold"
                                                    >
                                                        <Eye className="h-3.5 w-3.5 mr-1.5" /> 
                                                        View
                                                    </Button>
                                                    <Button 
                                                        variant="outline" 
                                                        size="sm" 
                                                        onClick={() => handleDownloadPdf(reg)}
                                                        disabled={downloadingId === reg.registration_id}
                                                        className="h-8 px-2 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 border-blue-500/20"
                                                        title="Download Convocation Admission PDF"
                                                    >
                                                        {downloadingId === reg.registration_id ? <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-500" /> : <FileDown className="h-3.5 w-3.5" />}
                                                    </Button>
                                                    <Button 
                                                        variant="outline" 
                                                        size="sm" 
                                                        onClick={() => setBookingToDelete(reg)} 
                                                        className="h-8 px-2 text-[11px] font-semibold text-destructive hover:bg-destructive/10 hover:text-destructive border-destructive/20"
                                                        title="Delete Booking"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </Button>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                        )
                                    }) : (
                                        <TableRow><TableCell colSpan={7} className="text-center h-32 text-muted-foreground italic">No registrations found.</TableCell></TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </CardContent>
                 <CardFooter className="flex items-center justify-center space-x-2 py-4 border-t bg-muted/10">
                     <Button variant="outline" size="sm" onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))} disabled={currentPage === 1}>Previous</Button>
                     <div className="flex items-center justify-center text-sm font-medium">
                        Page 
                        <Input
                            key={currentPage}
                            type="number"
                            defaultValue={currentPage}
                            onKeyDown={handlePageInputChange}
                            className="h-8 w-16 mx-2 text-center"
                        />
                        of {totalPages || 1}
                    </div>
                     <Button variant="outline" size="sm" onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages || 1))} disabled={currentPage === totalPages || totalPages === 0}>Next</Button>
                </CardFooter>
            </Card>
            {isLoadingStudentData && paginatedRegistrations.length > 0 && (
                <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 bg-primary text-primary-foreground px-4 py-2 rounded-full shadow-2xl animate-in fade-in-50 slide-in-from-bottom-4 flex items-center gap-2 text-xs font-bold">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Hydrating Academic Performance Data...
                </div>
            )}
        </div>
    );
}
