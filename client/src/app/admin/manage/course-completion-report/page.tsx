
"use client";

import { useState, useMemo, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getParentCourses, getBatches } from '@/lib/actions/courses';
import { getStudentsByCourseCode } from '@/lib/actions/delivery';
import { getStudentFullInfo } from '@/lib/actions/users';
import { getGeneratedCertificatesByBatch } from '@/lib/actions/certificates';
import type { ParentCourse, Batch, StudentInBatch, FullStudentData, GeneratedCertificateBatchInfo } from '@/lib/types';
import { Card } from '@/components/ui/card';
import { DataTable, EmptyState, FormField, PageHeader, StatusBadge, type DataTableColumn } from '@/components/admin/ui';
import { downloadCsv } from '@/lib/csv';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Download, Loader2 } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { format } from 'date-fns';

type Enrollment = FullStudentData['studentEnrollments'][string];

/** One cell of a student's full record. The cells of a row share one request, and only the page on screen is loaded. */
function Detail({ student, batch, show }: {
    student: StudentInBatch;
    batch: string;
    show: (detail: { info: FullStudentData['studentInfo']; enrollment: Enrollment | undefined }) => ReactNode;
}) {
    const { data, isPending } = useQuery<FullStudentData>({
        queryKey: ['studentFullInfo', student.username],
        queryFn: () => getStudentFullInfo(student.username),
        staleTime: 1000 * 60 * 5,
        retry: 1,
        refetchOnWindowFocus: false,
    });
    if (isPending) return <Skeleton className="h-4 w-20 max-md:ml-auto" />;
    if (!data) return <span className="text-muted-foreground">Not loaded</span>;
    return show({ info: data.studentInfo, enrollment: Object.values(data.studentEnrollments).find((e) => e.course_code === batch) });
}

/** The criteria that the student has not met, with how far they are. */
function Criteria({ criteria }: { criteria: Enrollment['criteria_details'] }) {
    const open = criteria.filter((c) => !c.evaluation.completed);
    if (open.length === 0) return <span className="text-muted-foreground">Nothing</span>;
    return open.map((c) => (
        <div key={c.id}>{c.list_name} <span className="tabular-nums text-muted-foreground">{c.evaluation.currentValue}/{c.evaluation.requiredValue}</span></div>
    ));
}

export default function CourseCompletionReportPage() {
    const [selectedParentCourseId, setSelectedParentCourseId] = useState<string>('');
    const [selectedBatchCode, setSelectedBatchCode] = useState<string>('');
    const [isExporting, setIsExporting] = useState(false);
    

    const { data: parentCourses, isLoading: isLoadingParentCourses } = useQuery<ParentCourse[]>({
        queryKey: ['parentCoursesForReport'],
        queryFn: getParentCourses,
        staleTime: Infinity,
    });

    const { data: allBatches, isLoading: isLoadingBatches } = useQuery<Batch[]>({
        queryKey: ['allBatchesForReport'],
        queryFn: getBatches,
        staleTime: Infinity,
    });

    const filteredBatches = useMemo(() => {
        if (!allBatches || !selectedParentCourseId) return [];
        return allBatches.filter(b => b.parent_course_id === selectedParentCourseId);
    }, [allBatches, selectedParentCourseId]);

    const { data: students, isLoading: isLoadingStudents, error, refetch } = useQuery<StudentInBatch[]>({
        queryKey: ['studentsByBatchForReport', selectedBatchCode],
        queryFn: () => getStudentsByCourseCode(selectedBatchCode),
        enabled: !!selectedBatchCode,
    });

    const { data: batchCertificates, isLoading: isLoadingBatchCerts } = useQuery<GeneratedCertificateBatchInfo[]>({
        queryKey: ['generatedCertsByBatch', selectedBatchCode],
        queryFn: () => getGeneratedCertificatesByBatch(selectedBatchCode),
        enabled: !!selectedBatchCode,
        staleTime: 1000 * 60 * 5,
    });

    const batchCertificatesMap = useMemo(() => {
        if (!batchCertificates) return new Map<string, GeneratedCertificateBatchInfo[]>();
        const map = new Map<string, GeneratedCertificateBatchInfo[]>();
        batchCertificates.forEach(cert => {
            const current = map.get(cert.student_number) || [];
            map.set(cert.student_number, [...current, cert]);
        });
        return map;
    }, [batchCertificates]);

    const estimatedExportTime = useMemo(() => {
        if (!students?.length) return 0;
        return Math.ceil(students.length / 10) * 1.5;
    }, [students]);

    const handleExport = async () => {
        if (!students || students.length === 0) {
            toast({ variant: 'destructive', title: 'No data to export' });
            return;
        }

        setIsExporting(true);
        try {
            toast({ 
                title: 'Preparing Export', 
                description: `Fetching detailed status. Estimated time: ${Math.ceil(estimatedExportTime)}s...` 
            });
            
            const courseName = parentCourses?.find(pc => pc.id === selectedParentCourseId)?.course_name || 'N/A';
            const allFullData: (FullStudentData | null)[] = [];
            const batchSize = 10;
            
            for (let i = 0; i < students.length; i += batchSize) {
                const batch = students.slice(i, i + batchSize);
                const batchResults = await Promise.all(
                    batch.map(s => getStudentFullInfo(s.username).catch(() => null))
                );
                allFullData.push(...batchResults);
                if (i + batchSize < students.length) {
                    await new Promise(resolve => setTimeout(resolve, 200));
                }
            }

            const headers = ['Course Name', 'Student ID', 'Full Name', 'Tel 1', 'Tel 2', 'Address Line 1', 'Address Line 2', 'City', 'District', 'Batch', 'Status', 'Avg Grade (%)', 'Certificate ID', 'Transcript ID', 'Workshop Cert ID', 'Missing Criteria'];
            const rows = students.map((s, idx) => {
                const data = allFullData[idx];
                const enrollment = data ? Object.values(data.studentEnrollments).find((e: any) => e.course_code === selectedBatchCode) : null;
                const isCompleted = enrollment?.certificate_eligibility || false;
                const missing = enrollment ? enrollment.criteria_details.filter((c: any) => !c.evaluation.completed).map((c: any) => c.list_name).join('; ') : 'Data Load Error';
                
                const certs = batchCertificatesMap.get(s.username) || [];
                const certId = certs.find(c => c.document_type === 'Certificate')?.certificate_id || '';
                const transId = certs.find(c => c.document_type === 'Transcript')?.certificate_id || '';
                const workshopId = certs.find(c => c.document_type === 'Workshop-Certificate')?.certificate_id || '';

                return [
                    courseName,
                    s.username,
                    s.full_name,
                    data?.studentInfo.telephone_1 || '',
                    data?.studentInfo.telephone_2 || '',
                    data?.studentInfo.address_line_1 || '',
                    data?.studentInfo.address_line_2 || '',
                    data?.studentInfo.city || '',
                    data?.studentInfo.district || '',
                    selectedBatchCode,
                    isCompleted ? 'Completed' : 'Incomplete',
                    enrollment?.assignment_grades.average_grade || '0.00',
                    certId,
                    transId,
                    workshopId,
                    missing
                ];
            });

            downloadCsv(`Completion_Report_${selectedBatchCode}_${format(new Date(), 'yyyyMMdd')}.csv`, headers.map((header, i) => [header, (row: unknown[]) => String(row[i] || '')]), rows);
            toast({ title: 'Export Successful', description: 'The report has been downloaded.' });
        } catch (err) {
            toast({ variant: 'destructive', title: 'Export Failed', description: 'Could not generate report.' });
        } finally {
            setIsExporting(false);
        }
    };

    const columns: DataTableColumn<StudentInBatch>[] = [
        { key: 'student', header: 'Student', cell: (s) => <span className="font-medium">{s.username}</span>, sortValue: (s) => s.username },
        { key: 'name', header: 'Full name', cell: (s) => s.full_name, sortValue: (s) => s.full_name },
        { key: 'phone', header: 'Phone', optional: 'shown', cell: (s) => <Detail student={s} batch={selectedBatchCode} show={({ info }) => [info.telephone_1, info.telephone_2].filter(Boolean).join(', ') || '-'} /> },
        { key: 'address', header: 'Address', optional: 'hidden', cell: (s) => <Detail student={s} batch={selectedBatchCode} show={({ info }) => [info.address_line_1, info.city].filter(Boolean).join(', ') || '-'} /> },
        {
            key: 'documents', header: 'Documents', optional: 'shown',
            cell: (s) => batchCertificatesMap.get(s.username)?.map((cert) => <div key={cert.certificate_id} className="whitespace-nowrap" title={cert.document_type}>{cert.certificate_id}</div>) ?? <span className="text-muted-foreground">None</span>,
        },
        {
            key: 'grade', header: 'Average grade', align: 'right', optional: 'shown',
            cell: (s) => <Detail student={s} batch={selectedBatchCode} show={({ enrollment }) => enrollment ? `${parseFloat(enrollment.assignment_grades.average_grade).toFixed(2)}%` : '-'} />,
        },
        {
            key: 'status', header: 'Status',
            cell: (s) => <Detail student={s} batch={selectedBatchCode} show={({ enrollment }) => enrollment?.certificate_eligibility ? <StatusBadge status="Completed" /> : <StatusBadge status="Incomplete" tone="warning" />} />,
        },
        {
            key: 'criteria', header: 'Not met yet',
            cell: (s) => <Detail student={s} batch={selectedBatchCode} show={({ enrollment }) => enrollment
                ? <Criteria criteria={enrollment.criteria_details} />
                : '-'} />,
        },
    ];

    return (
        <div className="space-y-8 p-4 pb-20 md:p-8">
            <PageHeader title="Course Completion Report" description="How far each student of a batch is, and which documents they got." />

            <div className="grid gap-4 sm:grid-cols-2 xl:max-w-4xl">
                <FormField id="report-course" label="Course">
                    <Select value={selectedParentCourseId} onValueChange={(val) => { setSelectedParentCourseId(val); setSelectedBatchCode(''); }}>
                        <SelectTrigger id="report-course"><SelectValue placeholder={isLoadingParentCourses ? "Loading..." : "Select a course"} /></SelectTrigger>
                        <SelectContent>
                            {parentCourses?.map(pc => <SelectItem key={pc.id} value={pc.id}>{pc.course_name}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </FormField>
                <FormField id="report-batch" label="Batch">
                    <Select value={selectedBatchCode} onValueChange={setSelectedBatchCode} disabled={!selectedParentCourseId || isLoadingBatches}>
                        <SelectTrigger id="report-batch"><SelectValue placeholder={isLoadingBatches ? "Loading..." : "Select a batch"} /></SelectTrigger>
                        <SelectContent>
                            {filteredBatches.map(b => <SelectItem key={b.id} value={b.courseCode}>{b.name} ({b.courseCode})</SelectItem>)}
                        </SelectContent>
                    </Select>
                </FormField>
            </div>

            {selectedBatchCode === '' ? (
                <Card><EmptyState title="Select a course and a batch" description="The progress of its students shows here." /></Card>
            ) : (
                <DataTable
                    key={selectedBatchCode}
                    rows={students}
                    columns={columns}
                    getRowId={(s) => String(s.student_course_id)}
                    saveColumnsAs="course-completion"
                    loading={isLoadingStudents}
                    error={error?.message}
                    onRetry={refetch}
                    searchText={(s) => `${s.username} ${s.full_name}`}
                    searchPlaceholder="Search by student number or name"
                    pageSize={25}
                    toolbar={
                        <Button variant="ghost" size="sm" className="h-9" onClick={handleExport} disabled={isExporting || isLoadingStudents || isLoadingBatchCerts || !students?.length} title={`Exports every student of the batch. Takes about ${Math.ceil(estimatedExportTime)} seconds.`}>
                            {isExporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}{isExporting ? 'Preparing' : 'Export all'}
                        </Button>
                    }
                    emptyTitle="No students in this batch"
                />
            )}
        </div>
    );
}
