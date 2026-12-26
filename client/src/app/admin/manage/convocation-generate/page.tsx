
"use client";

import { Fragment, useState, useMemo, useEffect, useCallback, useDeferredValue, memo } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
    getConvocationCeremonies,
    getConvocationRegistrations,
    generateAllCertificatesForBooking,
    getCertificatePrintStatusForStudents
} from '@/lib/actions/certificates';
import { getParentCourses } from '@/lib/actions/courses';
import { finalReportLoadKey, getFinalReport } from '@/lib/actions/convocation-report';
import { buildCeremonyRows, type CeremonyRow } from '@/lib/convocation/ceremony-numbers';
import type {
    ConvocationCeremony,
    ConvocationRegistration,
    ParentCourse,
    UserCertificatePrintStatus
} from '@/lib/types';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from '@/hooks/use-toast';
import {
    Award,
    Loader2,
    Search,
    Database,
    Printer,
    GraduationCap,
    PlayCircle,
    FileText,
    FileCheck,
    CheckCircle2,
    ListChecks
} from 'lucide-react';
import { LoadingProgress } from '@/components/admin/ui';
import { useAuth } from '@/contexts/AuthContext';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';
import { saveBulkPrintJob, type BulkPrintJobItem } from '@/lib/print/bulk-print-job';

const BULK_CONCURRENCY = 4;

type PrintStatusFilter = 'all' | 'not_generated' | 'not_printed' | 'printed';
type DocType = 'Certificate' | 'Transcript';

interface PrintJob {
    key: string;
    certificateId: string;
    url: string;
    label: string;
    studentNumber: string;
}

const courseIdsOf = (reg: ConvocationRegistration) =>
    String(reg.course_id || '').split(',').map(id => id.trim()).filter(Boolean);

const findDoc = (records: UserCertificatePrintStatus[] | undefined, courseId: string, type: DocType) =>
    records?.find(c => String(c.parent_course_id) === courseId && c.type === type);

const isPrinted = (doc?: UserCertificatePrintStatus) => String(doc?.print_status) === '1';

// Overall certificate state of one registration, used by the filter and the summary.
const registrationState = (reg: ConvocationRegistration, records: UserCertificatePrintStatus[] | undefined): Exclude<PrintStatusFilter, 'all'> => {
    const certs = courseIdsOf(reg).map(id => findDoc(records, id, 'Certificate'));
    if (certs.length === 0 || certs.some(c => !c)) return 'not_generated';
    return certs.every(isPrinted) ? 'printed' : 'not_printed';
};

// Compact status chip: document id + printed state + print button in one pill.
const DocChip = ({
    kind,
    doc,
    fallbackLabel,
    busy,
    disabled,
    onPrint,
}: {
    kind: 'cert' | 'trans';
    doc?: UserCertificatePrintStatus;
    fallbackLabel: string;
    busy: boolean;
    disabled: boolean;
    onPrint: () => void;
}) => {
    const printed = isPrinted(doc);
    const Icon = kind === 'cert' ? FileCheck : FileText;
    return (
        <div
            className={`inline-flex items-center h-6 rounded border pl-1.5 pr-0 gap-1 text-[10px] whitespace-nowrap transition-colors ${
                printed
                    ? 'border-green-600/40 bg-green-600/10 text-green-700 dark:text-green-400'
                    : 'border-border bg-muted/40 text-foreground'
            }`}
            title={printed ? `Printed by ${doc?.print_by || '-'}` : 'Not printed yet'}
        >
            <Icon className="h-3 w-3 opacity-70" />
            <span className="font-mono font-semibold">{doc?.certificate_id || fallbackLabel}</span>
            {printed
                ? <CheckCircle2 className="h-3.5 w-3.5 text-green-600 dark:text-green-400" />
                : <span className="h-1.5 w-1.5 rounded-full bg-amber-500" title="Not printed" />}
            <Button
                size="icon"
                variant="ghost"
                className="h-6 w-6"
                title={printed ? 'Print again' : 'Print'}
                disabled={disabled}
                onClick={onPrint}
            >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
            </Button>
        </div>
    );
};

// --- Row: certificate + transcript status and print buttons for one booking ---
const BookingCertificateControl = memo(function BookingCertificateControl({ 
    registration,
    records,
    isLoadingStatus,
    courseNameMap,
    courseCodeMap,
    activeJobKey,
    onPrint,
    onGenerated,
}: { 
    registration: ConvocationRegistration;
    records: UserCertificatePrintStatus[] | undefined;
    isLoadingStatus: boolean;
    courseNameMap: Map<string, string>;
    courseCodeMap: Map<string, string>;
    activeJobKey: string | null;
    onPrint: (job: PrintJob) => void;
    onGenerated: (studentNumber: string) => void;
}) {
    const generateMutation = useMutation({
        mutationFn: () => generateAllCertificatesForBooking(registration.registration_id),
        onSuccess: (data) => {
            toast({ title: 'Generated', description: data.message });
            onGenerated(registration.student_number);
        },
        onError: (err: Error) => toast({ variant: 'destructive', title: 'Generation Failed', description: err.message })
    });

    if (isLoadingStatus) return <Skeleton className="h-6 w-64" />;

    const courseIds = courseIdsOf(registration);
    const allGenerated = courseIds.every(id => !!findDoc(records, id, 'Certificate'));
    const studentNumber = registration.student_number;

    // Short course label: "Certificate Course in Pharmacy Practice" -> "Certificate"
    const shortName = (id: string) => {
        const name = courseNameMap.get(id) || `Course ${id}`;
        return name.replace(/\s+in\s+pharmacy\s+practice$/i, '').replace(/\s+course$/i, '');
    };

    // One compact line per course: label, certificate chip, transcript chip; Generate sits at the end
    return (
        <div className="flex items-center gap-2">
            <div className="flex flex-col gap-1 min-w-0">
                {courseIds.map(id => {
                    const cert = findDoc(records, id, 'Certificate');
                    const transcript = findDoc(records, id, 'Transcript');
                    const parentCourseCode = courseCodeMap.get(id) || '';
                    const buildUrl = (docType: DocType) => cert
                        ? `/print/certificate/${cert.certificate_id}?doc_type=${docType}&student_number=${encodeURIComponent(studentNumber)}${parentCourseCode ? `&course_code=${encodeURIComponent(parentCourseCode)}` : ''}`
                        : '#';
                    const certKey = cert ? `${cert.certificate_id}-C` : '';
                    const transKey = cert ? `${cert.certificate_id}-T` : '';

                    return (
                        <div key={id} className="flex items-center gap-1.5">
                            <span className="w-20 shrink-0 truncate text-[10px] font-semibold uppercase text-muted-foreground" title={courseNameMap.get(id)}>
                                {shortName(id)}
                            </span>
                            {cert ? (
                                <>
                                    <DocChip
                                        kind="cert"
                                        doc={cert}
                                        fallbackLabel="Certificate"
                                        busy={activeJobKey === certKey}
                                        disabled={!!activeJobKey}
                                        onPrint={() => onPrint({ key: certKey, certificateId: cert.certificate_id, url: buildUrl('Certificate'), label: `Certificate ${cert.certificate_id}`, studentNumber })}
                                    />
                                    <DocChip
                                        kind="trans"
                                        doc={transcript}
                                        fallbackLabel="Transcript"
                                        busy={activeJobKey === transKey}
                                        disabled={!!activeJobKey}
                                        onPrint={() => onPrint({ key: transKey, certificateId: cert.certificate_id, url: buildUrl('Transcript'), label: 'Transcript', studentNumber })}
                                    />
                                </>
                            ) : (
                                <span className="inline-flex items-center h-6 rounded border border-dashed px-1.5 text-[9px] font-bold uppercase text-muted-foreground whitespace-nowrap">
                                    Not generated
                                </span>
                            )}
                        </div>
                    );
                })}
            </div>

            {!allGenerated && (
                <Button
                    size="sm"
                    variant="outline"
                    className="h-6 px-2 shrink-0 text-[10px] font-semibold border-primary/50 text-primary hover:bg-primary/10"
                    onClick={() => generateMutation.mutate()}
                    disabled={generateMutation.isPending}
                    title="Generate the missing certificates of this booking"
                >
                    {generateMutation.isPending ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <Award className="h-3 w-3 mr-1" />}
                    Generate
                </Button>
            )}
        </div>
    );
});

export default function ConvocationCertificateGenPage() {
    const queryClient = useQueryClient();
    const { user } = useAuth();
    const searchParams = useSearchParams();
    const [pickedCeremonyId, setSelectedCeremonyId] = useState(searchParams.get('ceremonyId') || '');
    const { data: ceremonies, isLoading: isLoadingCeremonies } = useQuery<ConvocationCeremony[]>({
        queryKey: ['convocationCeremonies'],
        queryFn: getConvocationCeremonies,
        staleTime: 10 * 60 * 1000,
    });
    // Certificates are issued only while the ceremony accepts bookings, also when a link names another one
    const openCeremonies = useMemo(() => ceremonies?.filter(c => String(c.accept_booking) === '1') ?? [], [ceremonies]);
    const selectedCeremonyId = openCeremonies.some(c => String(c.id) === pickedCeremonyId) ? pickedCeremonyId : '';
    // Always one session at a time, like the Ceremony Numbers page
    const [selectedSession, setSelectedSession] = useState('');
    const [selectedCourseId, setSelectedCourseId] = useState('all');
    const [printFilter, setPrintFilter] = useState<PrintStatusFilter>('all');
    const [searchTerm, setSearchTerm] = useState('');
    const deferredSearch = useDeferredValue(searchTerm);
    const [rawDataReg, setRawDataReg] = useState<ConvocationRegistration | null>(null);
    const [activeJobKey, setActiveJobKey] = useState<string | null>(null);

    // Bulk Generation States
    const [isBulkOpen, setIsBulkOpen] = useState(false);
    const [bulkProgress, setBulkProgress] = useState(0);
    const [isBulkGenerating, setIsBulkGenerating] = useState(false);
    const [bulkCurrentIndex, setBulkCurrentIndex] = useState(0);
    const [bulkTotalCount, setBulkTotalCount] = useState(0);
    const [bulkProcessingDetails, setBulkProcessingDetails] = useState('');
    const [bulkEtah, setBulkEtah] = useState<string | null>(null);


    const { data: registrations, isLoading: isLoadingRegs } = useQuery<ConvocationRegistration[]>({
        queryKey: ['convocationRegistrations', selectedCeremonyId],
        queryFn: () => getConvocationRegistrations(selectedCeremonyId || undefined),
        enabled: !!selectedCeremonyId,
        staleTime: 60 * 1000,
    });

    const { data: parentCourses } = useQuery<ParentCourse[]>({
        queryKey: ['allParentCourses'],
        queryFn: getParentCourses,
        staleTime: Infinity,
    });

    // Final student list order (same as the Ceremony Numbers page: session, then Merits,
    // Advanced + Certificate, each course, late bookings). Loads in the background.
    const { data: finalReport, isLoading: isLoadingOrder } = useQuery({
        queryKey: ['convocationFinalReport', selectedCeremonyId],
        queryFn: () => getFinalReport(selectedCeremonyId),
        enabled: !!selectedCeremonyId,
        staleTime: 5 * 60 * 1000,
        refetchOnWindowFocus: false,
    });
    const listOrder = useMemo(() => {
        const map = new Map<string, { index: number; position: number; list: string; number: string; row: CeremonyRow }>();
        if (!finalReport) return map;
        const perSession = new Map<number, number>();
        buildCeremonyRows(finalReport).forEach((r, index) => {
            // Position in its session list (1-based), same as the # column of the Ceremony Numbers page
            const position = (perSession.get(r.session) ?? 0) + 1;
            perSession.set(r.session, position);
            map.set(String(r.reference_number), { index, position, list: r.list, number: r.current || r.suggested, row: r });
        });
        return map;
    }, [finalReport]);

    // Active bookings only (rejected / canceled are never issued), in final student list order.
    // Bookings missing from the list keep their original order at the end.
    const activeRegs = useMemo(() => {
        const list = (registrations || []).filter(r =>
            r.registration_status !== 'Rejected' && r.registration_status !== 'Canceled'
        );
        if (listOrder.size === 0) return list;
        const pos = (r: ConvocationRegistration) => listOrder.get(String(r.reference_number))?.index ?? Number.MAX_SAFE_INTEGER;
        return list.map((r, i) => ({ r, i })).sort((a, b) => (pos(a.r) - pos(b.r)) || (a.i - b.i)).map(x => x.r);
    }, [registrations, listOrder]);

    const sessionCounts = useMemo(() => {
        const map = new Map<string, number>();
        activeRegs.forEach(r => map.set(String(r.session), (map.get(String(r.session)) ?? 0) + 1));
        return Array.from(map.entries()).sort((a, b) => Number(a[0]) - Number(b[0]));
    }, [activeRegs]);

    // Pick the first session when a ceremony loads (or the chosen one has no bookings)
    useEffect(() => {
        if (sessionCounts.length && !sessionCounts.some(([s]) => s === selectedSession)) {
            setSelectedSession(sessionCounts[0][0]);
        }
    }, [sessionCounts, selectedSession]);

    // The "Print certificates" link (print=1): bulk print needs a course, so start with the one most students booked
    const [pickPrintCourse, setPickPrintCourse] = useState(searchParams.get('print') === '1');
    useEffect(() => {
        if (!pickPrintCourse || activeRegs.length === 0) return;
        const bookings = new Map<string, number>();
        activeRegs.flatMap(courseIdsOf).forEach(id => bookings.set(id, (bookings.get(id) ?? 0) + 1));
        const [most] = Array.from(bookings.entries()).sort((a, b) => b[1] - a[1]);
        if (most) setSelectedCourseId(most[0]);
        setPickPrintCourse(false);
    }, [pickPrintCourse, activeRegs]);

    const studentNumbers = useMemo(() =>
        Array.from(new Set(activeRegs.map(r => r.student_number))).sort(),
    [activeRegs]);

    // Whole-ceremony status (for counts, filter, bulk). Starts after the visible page has loaded,
    // with low concurrency, so it never blocks the rows on screen.
    const [allowFullLoad, setAllowFullLoad] = useState(false);
    useEffect(() => { setAllowFullLoad(false); }, [selectedCeremonyId]);
    const { data: statusRecords, isLoading: isLoadingAllStatus } = useQuery<UserCertificatePrintStatus[]>({
        queryKey: ['convocationPrintStatus', selectedCeremonyId, 'all', studentNumbers.length],
        queryFn: () => getCertificatePrintStatusForStudents(studentNumbers, 3),
        enabled: allowFullLoad && studentNumbers.length > 0,
        staleTime: 5 * 60 * 1000,
    });
    const isAllStatusReady = !!statusRecords;

    const groupByStudent = (rows: UserCertificatePrintStatus[] | undefined) => {
        const map = new Map<string, UserCertificatePrintStatus[]>();
        (rows || []).forEach(r => {
            const list = map.get(r.student_number);
            if (list) list.push(r); else map.set(r.student_number, [r]);
        });
        return map;
    };
    const allRecordsByStudent = useMemo(() => groupByStudent(statusRecords), [statusRecords]);

    const refreshStatus = useCallback(() => {
        queryClient.invalidateQueries({ queryKey: ['convocationPrintStatus', selectedCeremonyId] });
    }, [queryClient, selectedCeremonyId]);

    // Refresh one student only and patch every cached status list (cheap after a print or generate).
    const refreshStudent = useCallback(async (studentNumber: string) => {
        try {
            const fresh = await getCertificatePrintStatusForStudents([studentNumber]);
            queryClient.setQueriesData<UserCertificatePrintStatus[]>(
                { queryKey: ['convocationPrintStatus', selectedCeremonyId] },
                old => old ? [...old.filter(r => r.student_number !== studentNumber), ...fresh] : old
            );
        } catch {
            refreshStatus();
        }
    }, [queryClient, selectedCeremonyId, refreshStatus]);

    const courseNameMap = useMemo(() => new Map((parentCourses || []).map(c => [String(c.id), c.course_name])), [parentCourses]);
    const courseCodeMap = useMemo(() => new Map((parentCourses || []).map(c => [String(c.id), c.course_code])), [parentCourses]);

    // Registrations matching session / course / search (before the print-status filter).
    const baseFilteredRegs = useMemo(() => {
        const lower = deferredSearch.trim().toLowerCase();
        return activeRegs.filter(r => {
            const matchesSearch = !lower ||
                r.student_number.toLowerCase().includes(lower) ||
                (r.reference_number || '').toLowerCase().includes(lower) ||
                (r.name_on_certificate || '').toLowerCase().includes(lower) ||
                (listOrder.get(String(r.reference_number))?.number || '').toLowerCase().includes(lower);
            const matchesSession = String(r.session) === String(selectedSession);
            const matchesCourse = selectedCourseId === 'all' || courseIdsOf(r).includes(String(selectedCourseId));
            return matchesSearch && matchesSession && matchesCourse;
        });
    }, [activeRegs, deferredSearch, selectedSession, selectedCourseId, listOrder]);

    const stateByReg = useMemo(() => {
        const map = new Map<string, Exclude<PrintStatusFilter, 'all'>>();
        if (!isAllStatusReady) return map;
        baseFilteredRegs.forEach(r => map.set(r.registration_id, registrationState(r, allRecordsByStudent.get(r.student_number))));
        return map;
    }, [baseFilteredRegs, allRecordsByStudent, isAllStatusReady]);

    const summary = useMemo(() => {
        const counts = { not_generated: 0, not_printed: 0, printed: 0 };
        stateByReg.forEach(s => { counts[s]++; });
        return counts;
    }, [stateByReg]);

    const filteredRegs = useMemo(() =>
        printFilter === 'all' || !isAllStatusReady ? baseFilteredRegs : baseFilteredRegs.filter(r => stateByReg.get(r.registration_id) === printFilter),
    [baseFilteredRegs, stateByReg, printFilter, isAllStatusReady]);

    // Whole session in one list, like the Ceremony Numbers page (no pages)
    const paginatedRegs = filteredRegs;

    // Visible page status: loads first so rows show quickly while the full set is still loading.
    const pageStudentNumbers = useMemo(() =>
        Array.from(new Set(paginatedRegs.map(r => r.student_number))).sort(),
    [paginatedRegs]);
    const { data: pageStatusRecords, isLoading: isLoadingPageStatus } = useQuery<UserCertificatePrintStatus[]>({
        queryKey: ['convocationPrintStatus', selectedCeremonyId, 'page', pageStudentNumbers.join(',')],
        queryFn: () => getCertificatePrintStatusForStudents(pageStudentNumbers),
        enabled: !isAllStatusReady && pageStudentNumbers.length > 0,
        staleTime: 5 * 60 * 1000,
    });
    const pageRecordsByStudent = useMemo(() => groupByStudent(pageStatusRecords), [pageStatusRecords]);

    useEffect(() => { if (pageStatusRecords) setAllowFullLoad(true); }, [pageStatusRecords]);

    const recordsByStudent = isAllStatusReady ? allRecordsByStudent : pageRecordsByStudent;
    const isLoadingStatus = !isAllStatusReady && isLoadingPageStatus;


    // Print inside a preview modal on the same page (no new window).
    // The print page (?embed=1) loads, posts 'ready', opens the print dialog, marks the document
    // as printed, then posts 'printed' back.
    const [printJob, setPrintJob] = useState<PrintJob | null>(null);
    const [printFrameReady, setPrintFrameReady] = useState(false);
    const [printFrameError, setPrintFrameError] = useState<string | null>(null);

    const closePrintJob = useCallback(() => {
        setPrintJob(null);
        setActiveJobKey(null);
        setPrintFrameReady(false);
        setPrintFrameError(null);
    }, []);

    const handlePrint = useCallback((job: PrintJob) => {
        setPrintFrameReady(false);
        setPrintFrameError(null);
        setActiveJobKey(job.key);
        setPrintJob(job);
    }, []);

    useEffect(() => {
        if (!printJob) return;
        const onMessage = (event: MessageEvent) => {
            if (event.origin !== window.location.origin || event.data?.source !== 'certificate-print' || event.data?.certificateId !== printJob.certificateId) return;
            if (event.data.status === 'ready') {
                setPrintFrameReady(true);
            } else if (event.data.status === 'printed') {
                toast({ title: 'Printed', description: `${printJob.label} marked as printed.` });
                if (printJob.key.startsWith('bulk-')) refreshStatus(); else refreshStudent(printJob.studentNumber);
                closePrintJob();
            } else {
                setPrintFrameReady(true);
                setPrintFrameError(event.data.error || 'Could not print document.');
            }
        };
        window.addEventListener('message', onMessage);
        return () => window.removeEventListener('message', onMessage);
    }, [printJob, refreshStudent, refreshStatus, closePrintJob]);

    const isBulkJob = !!printJob?.key.startsWith('bulk-');
    const printFrameSrc = printJob
        ? `${printJob.url}${printJob.url.includes('?') ? '&' : '?'}embed=1&print_by=${encodeURIComponent(user?.username || 'Admin')}`
        : '';

    const handleBulkGenerate = async () => {
        // Only bookings that still have missing certificates need a call.
        const targets = filteredRegs.filter(r => stateByReg.get(r.registration_id) === 'not_generated');
        if (targets.length === 0) {
            toast({ title: 'Nothing to generate', description: 'All filtered students already have certificates.' });
            return;
        }

        setIsBulkGenerating(true);
        setBulkTotalCount(targets.length);
        setBulkCurrentIndex(0);
        setBulkProgress(0);
        setBulkEtah(null);
        const startTime = Date.now();
        let done = 0;
        let failed = 0;
        let next = 0;

        const worker = async () => {
            while (next < targets.length) {
                const reg = targets[next++];
                setBulkProcessingDetails(`${reg.student_number} - ${reg.name_on_certificate || 'Student'}`);
                try {
                    await generateAllCertificatesForBooking(reg.registration_id);
                } catch (error) {
                    failed++;
                    console.error(`Failed to generate for ${reg.student_number}:`, error);
                }
                done++;
                setBulkCurrentIndex(done);
                setBulkProgress(Math.round((done / targets.length) * 100));
                const etrSeconds = Math.round(((Date.now() - startTime) / done) * (targets.length - done) / 1000);
                setBulkEtah(etrSeconds > 60 ? `${Math.floor(etrSeconds / 60)}m ${etrSeconds % 60}s` : `${etrSeconds}s`);
            }
        };
        await Promise.all(Array.from({ length: Math.min(BULK_CONCURRENCY, targets.length) }, worker));

        setIsBulkGenerating(false);
        setBulkProcessingDetails('Process Complete!');
        toast({
            variant: failed ? 'destructive' : 'default',
            title: 'Bulk Generation Finished',
            description: `Processed ${targets.length} records${failed ? `, ${failed} failed` : ''}.`,
        });
        refreshStatus();
    };

    const pendingGenerationCount = useMemo(() =>
        filteredRegs.filter(r => stateByReg.get(r.registration_id) === 'not_generated').length,
    [filteredRegs, stateByReg]);

    // Bulk print (in SOS): one course at a time, uses the same print page logic per student.
    const [bulkOnlyNotPrinted, setBulkOnlyNotPrinted] = useState(true);
    const bulkPrintDisabled = selectedCourseId === 'all' || !isAllStatusReady;

    const bulkPrintItems = useMemo(() => {
        const build = (docType: DocType): BulkPrintJobItem[] => {
            if (selectedCourseId === 'all' || !isAllStatusReady) return [];
            const out: BulkPrintJobItem[] = [];
            filteredRegs.forEach(r => {
                if (!courseIdsOf(r).includes(String(selectedCourseId))) return;
                const records = allRecordsByStudent.get(r.student_number);
                const cert = findDoc(records, String(selectedCourseId), 'Certificate');
                if (!cert) return;
                if (bulkOnlyNotPrinted && isPrinted(findDoc(records, String(selectedCourseId), docType))) return;
                out.push({ certificateId: cert.certificate_id, studentNumber: r.student_number, batchCode: cert.course_code, issueDate: cert.print_date });
            });
            return out;
        };
        return { Certificate: build('Certificate'), Transcript: build('Transcript') };
    }, [filteredRegs, allRecordsByStudent, selectedCourseId, isAllStatusReady, bulkOnlyNotPrinted]);

    const startBulkPrint = (docType: DocType, mode: 'documents' | 'table' = 'documents') => {
        const items = bulkPrintItems[docType];
        if (items.length === 0) return;
        const jobId = saveBulkPrintJob({
            docType,
            mode,
            courseName: courseNameMap.get(String(selectedCourseId)) || '',
            parentCourseId: String(selectedCourseId),
            parentCourseCode: courseCodeMap.get(String(selectedCourseId)) || '',
            printBy: user?.username || 'Admin',
            items,
        });
        handlePrint({
            key: `bulk-${jobId}`,
            certificateId: `bulk:${jobId}`,
            url: `/print/certificate/bulk?job=${jobId}`,
            label: mode === 'table'
                ? `${docType} verification table (${items.length})`
                : `${items.length} ${docType === 'Transcript' ? 'transcripts' : 'certificates'}`,
            studentNumber: courseNameMap.get(String(selectedCourseId)) || '',
        });
    };


    const statTiles: { key: PrintStatusFilter; label: string; value: number | null; tone: string }[] = [
        { key: 'all', label: 'Total', value: baseFilteredRegs.length, tone: 'text-foreground' },
        { key: 'not_generated', label: 'Not generated', value: isAllStatusReady ? summary.not_generated : null, tone: 'text-muted-foreground' },
        { key: 'not_printed', label: 'Not printed', value: isAllStatusReady ? summary.not_printed : null, tone: 'text-amber-600 dark:text-amber-400' },
        { key: 'printed', label: 'Printed', value: isAllStatusReady ? summary.printed : null, tone: 'text-green-600 dark:text-green-400' },
    ];

    return (
        <div className="p-4 md:p-8 space-y-5 pb-20">
            <header className="flex flex-col md:flex-row justify-between md:items-end gap-4">
                <div>
                    <h1 className="text-2xl md:text-3xl font-headline font-semibold">Convocation Certificate Issuance</h1>
                    <p className="text-sm text-muted-foreground">Generate, print and track certificates and transcripts for each ceremony.</p>
                </div>
                <Dialog open={isBulkOpen} onOpenChange={(open) => !isBulkGenerating && setIsBulkOpen(open)}>
                    <DialogTrigger asChild>
                        <Button disabled={!selectedCeremonyId || !isAllStatusReady || pendingGenerationCount === 0}>
                            {selectedCeremonyId && !isAllStatusReady
                                ? <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                : <PlayCircle className="mr-2 h-4 w-4" />}
                            {selectedCeremonyId && !isAllStatusReady ? 'Checking status…' : `Generate Missing (${pendingGenerationCount})`}
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-md" hideCloseButton={isBulkGenerating}>
                        <DialogHeader>
                            <DialogTitle>Bulk Certificate Generation</DialogTitle>
                            <DialogDescription>
                                This will generate missing certificates for {pendingGenerationCount} students in the current filtered list.
                            </DialogDescription>
                        </DialogHeader>
                        <div className="py-6 space-y-6">
                            {isBulkGenerating ? (
                                <div className="space-y-4">
                                    <div className="flex justify-between items-end">
                                        <div className="space-y-1">
                                            <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Currently Processing</p>
                                            <p className="text-sm font-semibold truncate max-w-[250px]">{bulkProcessingDetails}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Remaining Time</p>
                                            <p className="text-sm font-mono font-bold text-primary">{bulkEtah || 'Calculating...'}</p>
                                        </div>
                                    </div>
                                    <Progress value={bulkProgress} className="h-3" />
                                    <div className="flex justify-between text-[10px] font-bold text-muted-foreground uppercase">
                                        <span>Progress: {bulkProgress}%</span>
                                        <span>{bulkCurrentIndex} of {bulkTotalCount}</span>
                                    </div>
                                </div>
                            ) : (
                                <div className="text-center p-4 bg-muted rounded-lg">
                                    <Award className="h-12 w-12 text-primary mx-auto mb-2 opacity-50" />
                                    <p className="text-sm font-medium">Ready to process {pendingGenerationCount} records.</p>
                                    <p className="text-xs text-muted-foreground mt-1">Estimated time: ~{Math.ceil(pendingGenerationCount * 1.5 / BULK_CONCURRENCY)} seconds</p>
                                </div>
                            )}
                        </div>
                        <DialogFooter>
                            <Button variant="outline" onClick={() => setIsBulkOpen(false)} disabled={isBulkGenerating}>Cancel</Button>
                            {!isBulkGenerating && bulkProgress !== 100 && (
                                <Button onClick={handleBulkGenerate}>Start Generation</Button>
                            )}
                            {bulkProgress === 100 && !isBulkGenerating && (
                                <Button onClick={() => { setIsBulkOpen(false); setBulkProgress(0); }}>Done</Button>
                            )}
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </header>

            {/* Filter toolbar */}
            <Card className="shadow-sm">
                <CardContent className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-3 items-end">
                    <div className="space-y-1.5 xl:col-span-3">
                        <Label className="text-xs">Ceremony</Label>
                        <Select value={selectedCeremonyId} onValueChange={setSelectedCeremonyId}>
                            <SelectTrigger>
                                <SelectValue placeholder={isLoadingCeremonies ? "Loading..." : "Choose ceremony"} />
                            </SelectTrigger>
                            <SelectContent>
                                {openCeremonies.map(c => (
                                    <SelectItem key={c.id} value={String(c.id)}>{c.convocation_name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1.5 xl:col-span-3">
                        <Label className="text-xs">Session</Label>
                        {sessionCounts.length > 0 ? (
                            <Tabs value={selectedSession} onValueChange={setSelectedSession}>
                                <TabsList className="h-10 w-full">
                                    {sessionCounts.map(([s, n]) => (
                                        <TabsTrigger key={s} value={s} className="flex-1">Session {s} ({n})</TabsTrigger>
                                    ))}
                                </TabsList>
                            </Tabs>
                        ) : (
                            <div className="h-10 rounded-md border border-dashed flex items-center px-3 text-sm text-muted-foreground">
                                {selectedCeremonyId ? 'Loading…' : 'Choose a ceremony'}
                            </div>
                        )}
                    </div>
                    <div className="space-y-1.5 xl:col-span-3">
                        <Label className="text-xs">Course</Label>
                        <Select value={selectedCourseId} onValueChange={setSelectedCourseId}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All courses</SelectItem>
                                {parentCourses?.map(c => (
                                    <SelectItem key={c.id} value={String(c.id)}>{c.course_name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1.5 xl:col-span-3">
                        <Label className="text-xs">Search</Label>
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <input 
                                placeholder="Student ID, name or ref #" 
                                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 pl-10" 
                                value={searchTerm} 
                                onChange={(e) => setSearchTerm(e.target.value)} 
                            />
                        </div>
                    </div>
                </CardContent>
            </Card>

            {selectedCeremonyId && (
                <>
                    {/* Status tiles double as the print-status filter */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                        {statTiles.map(t => {
                            const active = printFilter === t.key;
                            const clickable = t.key === 'all' || isAllStatusReady;
                            return (
                                <button
                                    key={t.key}
                                    type="button"
                                    disabled={!clickable}
                                    onClick={() => setPrintFilter(t.key)}
                                    className={`text-left rounded-lg border p-3 transition-all ${
                                        active ? 'border-primary ring-2 ring-primary/30 bg-primary/5' : 'bg-card hover:border-primary/50'
                                    } ${clickable ? 'cursor-pointer' : 'cursor-default opacity-80'}`}
                                >
                                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t.label}</p>
                                    <p className={`text-2xl font-bold tabular-nums ${t.tone}`}>
                                        {t.value === null ? <Loader2 className="h-5 w-5 my-1.5 animate-spin opacity-50" /> : t.value}
                                    </p>
                                </button>
                            );
                        })}
                    </div>

                    {/* Bulk print in SOS: pick a course, then print every listed student in one go */}
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-muted-foreground mr-1">Bulk print:</span>
                        <Button size="sm" variant="outline" className="h-7 text-xs" title="Check list before printing certificates (does not change print status)" disabled={bulkPrintDisabled || bulkPrintItems.Certificate.length === 0 || !!activeJobKey} onClick={() => startBulkPrint('Certificate', 'table')}>
                            <ListChecks className="h-3 w-3 mr-1.5" />Cert table
                        </Button>
                        <Button size="sm" variant="outline" className="h-7 text-xs" disabled={bulkPrintDisabled || bulkPrintItems.Certificate.length === 0 || !!activeJobKey} onClick={() => startBulkPrint('Certificate')}>
                            <FileCheck className="h-3 w-3 mr-1.5" />Certificates{!bulkPrintDisabled && ` (${bulkPrintItems.Certificate.length})`}
                        </Button>
                        <Button size="sm" variant="outline" className="h-7 text-xs" title="Check list before printing transcripts (does not change print status)" disabled={bulkPrintDisabled || bulkPrintItems.Transcript.length === 0 || !!activeJobKey} onClick={() => startBulkPrint('Transcript', 'table')}>
                            <ListChecks className="h-3 w-3 mr-1.5" />Trans table
                        </Button>
                        <Button size="sm" variant="outline" className="h-7 text-xs" disabled={bulkPrintDisabled || bulkPrintItems.Transcript.length === 0 || !!activeJobKey} onClick={() => startBulkPrint('Transcript')}>
                            <FileText className="h-3 w-3 mr-1.5" />Transcripts{!bulkPrintDisabled && ` (${bulkPrintItems.Transcript.length})`}
                        </Button>
                        <label className="flex items-center gap-1.5 text-xs text-muted-foreground ml-1 cursor-pointer select-none">
                            <input type="checkbox" className="h-3.5 w-3.5 accent-primary" checked={bulkOnlyNotPrinted} onChange={e => setBulkOnlyNotPrinted(e.target.checked)} />
                            Only not printed
                        </label>
                        {selectedCourseId === 'all' && <span className="text-[11px] italic text-muted-foreground">Select a course to enable. Session and search filters apply too.</span>}
                    </div>
                </>
            )}

            <Card className="shadow-sm overflow-hidden">
                <CardContent className="p-0">
                    {isLoadingRegs || (selectedCeremonyId && isLoadingOrder) ? (
                        <div className="p-6 space-y-3">
                            <LoadingProgress loadKey={finalReportLoadKey(selectedCeremonyId)} title="Loading the final list" description="Reading the bookings, results and medals of every student." />
                            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
                        </div>
                    ) : selectedCeremonyId ? (
                        <div className="w-full overflow-x-auto">
                            {/* Same columns and order as the Ceremony Numbers page, plus certificate / transcript issuing */}
                            <Table className="text-sm [&_th]:whitespace-nowrap [&_th]:h-9 [&_td]:py-1.5">
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-12">#</TableHead>
                                        <TableHead>Booking ID</TableHead>
                                        <TableHead>Student ID</TableHead>
                                        <TableHead>Name on Certificate</TableHead>
                                        <TableHead>Batch</TableHead>
                                        <TableHead className="text-right">Result %</TableHead>
                                        <TableHead>Grade</TableHead>
                                        <TableHead>Payment</TableHead>
                                        <TableHead>Ceremony No.</TableHead>
                                        <TableHead>Certificates &amp; Transcripts</TableHead>
                                        <TableHead className="w-10" />
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {paginatedRegs.length > 0 ? paginatedRegs.map((reg, i) => {
                                        const info = listOrder.get(String(reg.reference_number));
                                        const row = info?.row;
                                        // List header (Merits, Advanced + Certificate, a course…) like the Ceremony Numbers page
                                        const list = info?.list || '';
                                        const prevList = i > 0 ? listOrder.get(String(paginatedRegs[i - 1].reference_number))?.list || '' : null;
                                        const showHeader = !!list && list !== prevList;
                                        return (
                                        <Fragment key={reg.registration_id}>
                                        {showHeader && (
                                            <TableRow className="bg-muted/50 hover:bg-muted/50">
                                                <TableCell colSpan={11} className="py-1.5 font-semibold text-primary">{list}</TableCell>
                                            </TableRow>
                                        )}
                                        <TableRow>
                                            <TableCell className="text-muted-foreground">{info?.position ?? '-'}</TableCell>
                                            <TableCell className="font-mono">#{reg.reference_number}</TableCell>
                                            <TableCell className="font-mono">{reg.student_number}</TableCell>
                                            <TableCell>{row?.name || reg.name_on_certificate || 'N/A'}</TableCell>
                                            <TableCell className="text-xs">
                                                {row?.batches.length ? (
                                                    <div className="space-y-0.5">
                                                        {row.batches.map(b => (
                                                            <div key={b.code} className="flex items-center gap-2 whitespace-nowrap">
                                                                <span className="font-mono">{b.code}</span>
                                                                {b.result !== null && (
                                                                    <span className="text-muted-foreground">{b.result.toFixed(2)} · <span className="font-semibold text-foreground">{b.grade}</span></span>
                                                                )}
                                                            </div>
                                                        ))}
                                                    </div>
                                                ) : <span className="text-muted-foreground">-</span>}
                                            </TableCell>
                                            <TableCell className="text-right">{row?.result == null ? '-' : row.result.toFixed(2)}</TableCell>
                                            <TableCell>{row?.grade || '-'}</TableCell>
                                            <TableCell className="capitalize text-xs">{row?.payment_status || '-'}</TableCell>
                                            <TableCell className="font-mono">{info?.number || <span className="text-muted-foreground">-</span>}</TableCell>
                                            <TableCell>
                                                <BookingCertificateControl 
                                                    registration={reg}
                                                    records={recordsByStudent.get(reg.student_number)}
                                                    isLoadingStatus={isLoadingStatus}
                                                    courseNameMap={courseNameMap}
                                                    courseCodeMap={courseCodeMap}
                                                    activeJobKey={activeJobKey}
                                                    onPrint={handlePrint}
                                                    onGenerated={refreshStudent}
                                                />
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <Button variant="ghost" size="icon" className="h-7 w-7" title="Raw booking data" onClick={() => setRawDataReg(reg)}>
                                                    <Database className="h-4 w-4 opacity-50" />
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                        </Fragment>
                                        );
                                    }) : (
                                        <TableRow><TableCell colSpan={11} className="text-center h-32 text-muted-foreground">No matching registrations found.</TableCell></TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </div>
                    ) : (
                        <div className="text-center py-20 text-muted-foreground flex flex-col items-center">
                            <GraduationCap className="w-16 h-16 mb-4 opacity-20" />
                            <h3 className="text-lg font-semibold">Choose a ceremony</h3>
                            <p className="text-sm">Select a convocation ceremony above to load its registrations.</p>
                        </div>
                    )}
                </CardContent>
                {selectedCeremonyId && filteredRegs.length > 0 && (
                    <CardFooter className="border-t py-3">
                        <span className="text-xs text-muted-foreground">{filteredRegs.length} bookings · final student list order</span>
                    </CardFooter>
                )}
            </Card>

            {/* Print preview modal: the print page loads here and opens the print dialog itself */}
            <Dialog open={!!printJob} onOpenChange={(open) => !open && closePrintJob()}>
                <DialogContent className="max-w-5xl w-[95vw] p-0 gap-0 overflow-hidden">
                    <DialogHeader className="px-4 py-3 border-b">
                        <DialogTitle className="text-base flex items-center gap-2">
                            <Printer className="h-4 w-4" />
                            {printJob?.label} · {printJob?.studentNumber}
                        </DialogTitle>
                        <DialogDescription className="text-xs">
                            {printFrameError
                                ? printFrameError
                                : isBulkJob && printJob?.label.includes('verification table')
                                ? 'Verification list only. Printing it does not change print status.'
                                : isBulkJob
                                ? 'Students without eligibility, payment or results are skipped. Click Print when ready; all printed ones are marked as printed.'
                                : printFrameReady
                                ? 'Print dialog opened. It will be marked as printed when you finish.'
                                : 'Loading student records and grade…'}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="relative h-[75vh] bg-muted">
                        {printJob && (
                            <iframe key={printJob.key} src={printFrameSrc} className="w-full h-full border-0 bg-white" title="Print preview" />
                        )}
                        {!printFrameReady && !isBulkJob && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/80 backdrop-blur-sm">
                                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                                <p className="text-sm text-muted-foreground">Preparing document…</p>
                            </div>
                        )}
                    </div>
                </DialogContent>
            </Dialog>

            {/* One shared raw-data dialog instead of one per row */}
            <Dialog open={!!rawDataReg} onOpenChange={(open) => !open && setRawDataReg(null)}>
                <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>Raw Booking Data: {rawDataReg?.student_number}</DialogTitle>
                    </DialogHeader>
                    <div className="mt-4 p-4 rounded bg-muted font-mono text-[10px] overflow-auto max-h-[60vh]">
                        <pre>{JSON.stringify(rawDataReg, null, 2)}</pre>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
