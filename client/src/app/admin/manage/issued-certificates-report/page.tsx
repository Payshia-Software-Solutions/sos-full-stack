"use client";

import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getParentCourses, getBatches } from '@/lib/actions/courses';
import { getGeneratedCertificatesByBatch } from '@/lib/actions/certificates';
import { getStudentsByCourseCode } from '@/lib/actions/delivery';
import type { ParentCourse, Batch, GeneratedCertificateBatchInfo, StudentInBatch } from '@/lib/types';
import { Card } from '@/components/ui/card';
import { DataTable, EmptyState, FormField, PageHeader, StatusBadge, type DataTableColumn } from '@/components/admin/ui';
import { downloadCsv, type CsvColumn } from '@/lib/csv';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Download } from 'lucide-react';
import { format } from 'date-fns';

interface GroupedIssuance {
    student_number: string;
    full_name: string;
    name_on_certificate: string;
    certificate_id: string;
    transcript_id: string;
    workshop_certificate_id: string;
    status: string;
}

const issued = (id: string) => id || <span className="text-muted-foreground">Pending</span>;

const COLUMNS: DataTableColumn<GroupedIssuance>[] = [
    { key: 'student', header: 'Student', cell: (s) => <span className="font-medium">{s.student_number}</span>, sortValue: (s) => s.student_number },
    { key: 'name', header: 'Full name', cell: (s) => s.full_name, sortValue: (s) => s.full_name },
    { key: 'printed', header: 'Name on certificate', cell: (s) => s.name_on_certificate || '-', sortValue: (s) => s.name_on_certificate, optional: 'hidden' },
    { key: 'certificate', header: 'Certificate ID', cell: (s) => issued(s.certificate_id), sortValue: (s) => s.certificate_id, optional: 'shown' },
    { key: 'transcript', header: 'Transcript ID', cell: (s) => issued(s.transcript_id), sortValue: (s) => s.transcript_id, optional: 'shown' },
    { key: 'workshop', header: 'Workshop ID', cell: (s) => issued(s.workshop_certificate_id), sortValue: (s) => s.workshop_certificate_id, optional: 'shown' },
    { key: 'status', header: 'Status', cell: (s) => <StatusBadge status={s.status} />, sortValue: (s) => s.status },
];

const CSV_COLUMNS: CsvColumn<GroupedIssuance>[] = [
    ['Student ID', (s) => s.student_number],
    ['Full Name', (s) => s.full_name],
    ['Name on Certificate', (s) => s.name_on_certificate],
    ['Certificate ID', (s) => s.certificate_id],
    ['Transcript ID', (s) => s.transcript_id],
    ['Workshop Cert ID', (s) => s.workshop_certificate_id],
    ['Status', (s) => s.status],
];

export default function IssuedCertificatesReportPage() {
    const [selectedParentCourseId, setSelectedParentCourseId] = useState<string>('');
    const [selectedBatchCode, setSelectedBatchCode] = useState<string>('');

    const { data: parentCourses, isLoading: isLoadingParentCourses } = useQuery<ParentCourse[]>({
        queryKey: ['parentCoursesForIssuanceReport'],
        queryFn: getParentCourses,
        staleTime: Infinity,
    });

    const { data: allBatches, isLoading: isLoadingBatches } = useQuery<Batch[]>({
        queryKey: ['allBatchesForIssuanceReport'],
        queryFn: getBatches,
        staleTime: Infinity,
    });

    const { data: students, isPending: isLoadingStudents, error: studentsError, refetch: refetchStudents } = useQuery<StudentInBatch[]>({
        queryKey: ['studentsByBatchForIssuanceReport', selectedBatchCode],
        queryFn: () => getStudentsByCourseCode(selectedBatchCode),
        enabled: !!selectedBatchCode,
    });

    const issuance = useQuery<GeneratedCertificateBatchInfo[]>({
        queryKey: ['generatedCertsReport', selectedBatchCode],
        queryFn: () => getGeneratedCertificatesByBatch(selectedBatchCode),
        enabled: !!selectedBatchCode,
        staleTime: 1000 * 60 * 5,
    });

    const issuanceData = issuance.data;

    const filteredBatches = useMemo(() => {
        if (!allBatches || !selectedParentCourseId) return [];
        return allBatches.filter(b => b.parent_course_id === selectedParentCourseId);
    }, [allBatches, selectedParentCourseId]);

    const groupedData = useMemo(() => {
        if (!students) return [];
        
        const map = new Map<string, GroupedIssuance>();
        
        // Step 1: Add all enrolled students as the base
        students.forEach(s => {
            map.set(s.username, {
                student_number: s.username,
                full_name: s.full_name,
                name_on_certificate: '', // Will be filled from issuance data if available
                certificate_id: '',
                transcript_id: '',
                workshop_certificate_id: '',
                status: 'Pending'
            });
        });

        // Step 2: Merge issuance data
        if (issuanceData) {
            issuanceData.forEach(item => {
                const existing = map.get(item.student_number);
                if (existing) {
                    existing.name_on_certificate = item.name_on_certificate;
                    if (item.document_type === 'Certificate') {
                        existing.certificate_id = item.certificate_id;
                        if (item.print_status === '1') existing.status = 'Printed';
                    } else if (item.document_type === 'Transcript') {
                        existing.transcript_id = item.certificate_id;
                    } else if (item.document_type === 'Workshop-Certificate') {
                        existing.workshop_certificate_id = item.certificate_id;
                    }
                } else {
                    // This handles students who might have a cert but are somehow not in the enrollment list (edge cases)
                    map.set(item.student_number, {
                        student_number: item.student_number,
                        full_name: item.full_name,
                        name_on_certificate: item.name_on_certificate,
                        certificate_id: item.document_type === 'Certificate' ? item.certificate_id : '',
                        transcript_id: item.document_type === 'Transcript' ? item.certificate_id : '',
                        workshop_certificate_id: item.document_type === 'Workshop-Certificate' ? item.certificate_id : '',
                        status: item.print_status === '1' ? 'Printed' : 'Pending'
                    });
                }
            });
        }

        return Array.from(map.values());
    }, [students, issuanceData]);

    const exportRows = (rows: GroupedIssuance[]) => {
        const courseName = parentCourses?.find(pc => pc.id === selectedParentCourseId)?.course_name || 'N/A';
        downloadCsv(`Issuance_Report_${selectedBatchCode}_${format(new Date(), 'yyyyMMdd')}.csv`, [['Course Name', () => courseName], ...CSV_COLUMNS], rows);
    };

    const isLoading = isLoadingStudents || issuance.isPending;

    return (
        <div className="space-y-8 p-4 pb-20 md:p-8">
            <PageHeader title="Issued Certificates" description="The certificate, transcript and workshop certificate of each student in a batch." />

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
                <Card><EmptyState title="Select a course and a batch" description="Its students and their certificates show here." /></Card>
            ) : (
                <DataTable
                    key={selectedBatchCode}
                    rows={isLoading || studentsError || issuance.isError ? undefined : groupedData}
                    columns={COLUMNS}
                    getRowId={(s) => s.student_number}
                    saveColumnsAs="issued-certificates"
                    loading={isLoading}
                    error={(studentsError ?? issuance.error)?.message}
                    onRetry={() => { refetchStudents(); issuance.refetch(); }}
                    searchText={(s) => [s.student_number, s.full_name, s.name_on_certificate, s.certificate_id, s.transcript_id, s.workshop_certificate_id].join(' ')}
                    searchPlaceholder="Search by student, name or certificate ID"
                    filters={[{ key: 'status', label: 'Status', value: (s) => s.status, options: ['Printed', 'Pending'] }]}
                    toolbar={(matching) => (
                        <Button variant="ghost" size="sm" className="h-9" disabled={matching.length === 0} onClick={() => exportRows(matching)}>
            <Download className="mr-2 h-4 w-4" />Export
          </Button>
                    )}
                    emptyTitle="No students in this batch"
                />
            )}
        </div>
    );
}
