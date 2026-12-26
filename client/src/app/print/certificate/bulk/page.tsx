"use client";

// Bulk certificate / transcript printing.
// The admin list stores a job in localStorage (BULK_PRINT_STORAGE_PREFIX + id) and opens
// /print/certificate/bulk?job=<id> (in its preview modal). This page loads every student's
// print info with the same grade / eligibility logic as the single print page, skips the ones
// that may not be printed, renders the rest one per page, prints them in one dialog and then
// marks them all as printed.

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { getStudentPrintInfo } from '@/lib/actions/users';
import { getBatchByCode, getParentCourses } from '@/lib/actions/courses';
import { markDocumentsPrinted, type MarkPrintedItem } from '@/lib/actions/certificates';
import { resolveEnrollment, computeGrade } from '@/lib/print/certificate-grade';
import { fetchPrintTemplate, formatCompletionDate } from '@/lib/print/print-template';
import { CertificateLayout } from '@/components/print/CertificateLayout';
import type { ParentCourse } from '@/lib/types';
import { BULK_PRINT_STORAGE_PREFIX, type BulkPrintJob } from '@/lib/print/bulk-print-job';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Printer, Loader2, AlertTriangle, CheckCircle2 } from 'lucide-react';

const LOAD_CONCURRENCY = 4;

interface PreparedDoc {
    item: BulkPrintJob['items'][number];
    studentName: string;
    courseName: string;
    grade: string;
}

interface SkippedDoc {
    studentNumber: string;
    reason: string;
}

// One line of the verification table (every requested student, printable or not)
interface CheckRow {
    item: BulkPrintJob['items'][number];
    studentName: string;
    grade: string;
    printable: boolean;
    reason: string;
}

function BulkPrintContent() {
    const searchParams = useSearchParams();
    const jobId = searchParams.get('job') || '';
    const isEmbedded = typeof window !== 'undefined' && window.parent !== window;

    const [job, setJob] = useState<BulkPrintJob | null>(null);
    const [jobError, setJobError] = useState<string | null>(null);
    const [prepared, setPrepared] = useState<PreparedDoc[]>([]);
    const [skipped, setSkipped] = useState<SkippedDoc[]>([]);
    const [checkRows, setCheckRows] = useState<CheckRow[]>([]);
    const [loadedCount, setLoadedCount] = useState(0);
    // batch code -> formatted completion date (course.completion_date)
    const [completionByBatch, setCompletionByBatch] = useState<Record<string, string>>({});
    const [isPreparing, setIsPreparing] = useState(true);
    const [isMarking, setIsMarking] = useState(false);
    const [markedDone, setMarkedDone] = useState(false);
    const startedRef = useRef(false);

    const notifyParent = (payload: Record<string, unknown>) => {
        if (isEmbedded) {
            window.parent.postMessage({ source: 'certificate-print', certificateId: `bulk:${jobId}`, ...payload }, window.location.origin);
        }
    };

    useEffect(() => {
        try {
            const raw = localStorage.getItem(BULK_PRINT_STORAGE_PREFIX + jobId);
            if (!raw) throw new Error('Print job not found. Start the bulk print again from the list.');
            setJob(JSON.parse(raw));
        } catch (e) {
            setJobError((e as Error).message);
            setIsPreparing(false);
        }
    }, [jobId]);

    const { data: parentCourses } = useQuery<ParentCourse[]>({
        queryKey: ['allParentCourses'],
        queryFn: getParentCourses,
        staleTime: Infinity,
    });
    const courseData = useMemo(
        () => parentCourses?.find(c => String(c.id) === String(job?.parentCourseId)),
        [parentCourses, job?.parentCourseId]
    );

    const { data: templateData } = useQuery({
        queryKey: ['documentTemplateForPrint', job?.parentCourseCode, job?.docType],
        queryFn: () => fetchPrintTemplate(job!.parentCourseCode, job!.docType),
        enabled: !!job?.parentCourseCode,
    });

    // Load every student's print info, a few at a time, and decide who can be printed.
    useEffect(() => {
        if (!job || !parentCourses || startedRef.current) return;
        startedRef.current = true;

        const ok: PreparedDoc[] = [];
        const skip: SkippedDoc[] = [];
        const rows: CheckRow[] = [];
        let next = 0;
        let done = 0;

        // Completion dates of the batches in this job (one request per batch)
        const batchCodes = Array.from(new Set(job.items.map(it => it.batchCode).filter(Boolean)));
        const completionLoad = Promise.all(batchCodes.map(async code => {
            try {
                const batch = await getBatchByCode(code);
                return [code, formatCompletionDate(batch?.completion_date)] as const;
            } catch {
                return [code, ''] as const;
            }
        })).then(entries => setCompletionByBatch(Object.fromEntries(entries)));

        const worker = async () => {
            while (next < job.items.length) {
                const item = job.items[next++];
                try {
                    const info = await getStudentPrintInfo(item.studentNumber, [job.parentCourseCode]);
                    const enrollment = resolveEnrollment(info, {
                        batchCode: item.batchCode,
                        certCourseCode: item.batchCode,
                        parentCourseId: job.parentCourseId,
                        courseName: courseData?.course_name,
                    });
                    const result = computeGrade(info, enrollment, item.studentNumber, item.batchCode || courseData?.course_name || '');
                    rows.push({
                        item,
                        studentName: info?.studentInfo?.name_on_certificate || info?.studentInfo?.full_name || '-',
                        grade: result.finalGrade || '-',
                        printable: result.printable,
                        reason: result.printable ? '' : (result.gradeError || 'Not printable'),
                    });
                    if (result.printable) {
                        ok.push({
                            item,
                            studentName: info?.studentInfo?.name_on_certificate || info?.studentInfo?.full_name || 'Student Name',
                            courseName: enrollment?.parent_course_name || courseData?.course_name || 'Certificate Course',
                            grade: result.finalGrade || 'N/A',
                        });
                    } else {
                        skip.push({ studentNumber: item.studentNumber, reason: result.gradeError || result.finalGrade || 'Not printable' });
                    }
                } catch (e) {
                    const reason = `Could not load records: ${(e as Error).message}`;
                    skip.push({ studentNumber: item.studentNumber, reason });
                    rows.push({ item, studentName: '-', grade: '-', printable: false, reason });
                }
                done++;
                setLoadedCount(done);
            }
        };

        Promise.all([completionLoad, ...Array.from({ length: Math.min(LOAD_CONCURRENCY, job.items.length) }, worker)]).then(() => {
            // Keep the list order the admin chose
            const order = new Map(job.items.map((it, i) => [it.certificateId + it.studentNumber, i]));
            const key = (d: { item: BulkPrintJob['items'][number] }) => order.get(d.item.certificateId + d.item.studentNumber) ?? 0;
            setPrepared(ok.sort((a, b) => key(a) - key(b)));
            setSkipped(skip);
            setCheckRows(rows.sort((a, b) => key(a) - key(b)));
            setIsPreparing(false);
        });
    }, [job, parentCourses, courseData]);

    const isTableMode = job?.mode === 'table';
    const isReady = !isPreparing && (isTableMode || !!templateData) && !jobError;

    useEffect(() => {
        if (isReady) notifyParent({ status: 'ready' });
        if (jobError) notifyParent({ status: 'error', error: jobError });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isReady, jobError]);

    const handlePrint = async () => {
        // Lazy images never load before printing many pages, so force eager loading and cap the wait.
        const images = Array.from(document.images);
        images.forEach(img => { img.loading = 'eager'; });
        await Promise.race([
            Promise.all(images.filter(img => !img.complete).map(img => new Promise(res => {
                img.addEventListener('load', res, { once: true });
                img.addEventListener('error', res, { once: true });
            }))),
            new Promise(res => setTimeout(res, 15000)),
        ]);

        // The verification table is only a check list: printing it never changes print status.
        if (isTableMode) {
            window.print();
            return;
        }

        const onAfterPrint = async () => {
            window.removeEventListener('afterprint', onAfterPrint);
            if (!job || prepared.length === 0) return;
            setIsMarking(true);
            const items: MarkPrintedItem[] = prepared.map(d => job.docType === 'Transcript'
                ? { type: 'Transcript', student_number: d.item.studentNumber, course_code: d.item.batchCode }
                : { type: 'Certificate', certificate_id: d.item.certificateId });
            try {
                const res = await markDocumentsPrinted(items, job.printBy);
                setMarkedDone(true);
                notifyParent({ status: 'printed', count: prepared.length, failed: res.failed });
            } catch (e) {
                notifyParent({ status: 'error', error: (e as Error).message });
            } finally {
                setIsMarking(false);
            }
        };
        window.addEventListener('afterprint', onAfterPrint);
        window.print();
    };

    const total = job?.items.length || 0;
    const progress = total ? Math.round((loadedCount / total) * 100) : 0;

    return (
        <div className="bg-gray-200 min-h-screen print:bg-white">
            {/* Control panel (never printed) */}
            <div className="no-print sticky top-0 z-50 bg-white border-b shadow-sm">
                <div className="max-w-5xl mx-auto p-4 space-y-3">
                    {jobError ? (
                        <p className="text-sm text-red-600 flex items-center gap-2"><AlertTriangle className="h-4 w-4" />{jobError}</p>
                    ) : isPreparing ? (
                        <div className="space-y-2">
                            <div className="flex justify-between text-sm font-medium text-gray-700">
                                <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Checking eligibility and grades…</span>
                                <span className="tabular-nums">{loadedCount} / {total}</span>
                            </div>
                            <Progress value={progress} className="h-2" />
                        </div>
                    ) : (
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="text-sm text-gray-700">
                                <span className="font-semibold">{prepared.length}</span> {job?.docType === 'Transcript' ? 'transcripts' : 'certificates'} ready
                                {skipped.length > 0 && <span className="text-amber-700"> · {skipped.length} skipped</span>}
                                {markedDone && <span className="text-green-700 inline-flex items-center gap-1 ml-2"><CheckCircle2 className="h-4 w-4" />Marked as printed</span>}
                            </div>
                            <Button onClick={handlePrint} disabled={!isReady || (isTableMode ? checkRows.length === 0 : prepared.length === 0) || isMarking}>
                                {isMarking ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Printer className="mr-2 h-4 w-4" />}
                                {isMarking ? 'Saving status…' : isTableMode ? 'Print table' : `Print ${prepared.length}`}
                            </Button>
                        </div>
                    )}
                    {!isPreparing && !isTableMode && skipped.length > 0 && (
                        <details className="text-xs text-gray-700 bg-amber-50 border border-amber-200 rounded p-2">
                            <summary className="cursor-pointer font-semibold text-amber-800">Skipped students ({skipped.length}) — these will not be printed</summary>
                            <ul className="mt-2 space-y-1 max-h-48 overflow-auto">
                                {skipped.map((s, i) => (
                                    <li key={i}><span className="font-mono font-semibold">{s.studentNumber}</span>: {s.reason}</li>
                                ))}
                            </ul>
                        </details>
                    )}
                </div>
            </div>

            {/* Verification table: everyone in the job, with what would be printed and why some are skipped */}
            {!isPreparing && isTableMode && (
                <main className="p-8 print:p-0">
                    <style dangerouslySetInnerHTML={{ __html: '@page { size: A4 portrait; margin: 12mm; }' }} />
                    <div className="bg-white shadow-lg print:shadow-none mx-auto max-w-[210mm] p-6 print:p-0 text-black">
                        <h1 className="text-lg font-bold">{job?.docType === 'Transcript' ? 'Transcript' : 'Certificate'} Verification Table</h1>
                        <p className="text-xs text-gray-600 mb-3">
                            {job?.courseName || courseData?.course_name} · {checkRows.length} students · {checkRows.filter(r => r.printable).length} ready · {checkRows.filter(r => !r.printable).length} skipped · {new Date().toLocaleString()}
                        </p>
                        <table className="w-full text-[11px] border-collapse">
                            <thead>
                                <tr className="bg-gray-100">
                                    {['#', 'Student ID', 'Name on certificate', 'Batch', 'Certificate ID', 'Grade', 'Status'].map(h => (
                                        <th key={h} className="border border-gray-300 px-1.5 py-1 text-left font-semibold">{h}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {checkRows.map((r, i) => (
                                    <tr key={`${r.item.certificateId}-${r.item.studentNumber}`} className={r.printable ? '' : 'bg-amber-50'} style={{ breakInside: 'avoid' }}>
                                        <td className="border border-gray-300 px-1.5 py-1 tabular-nums">{i + 1}</td>
                                        <td className="border border-gray-300 px-1.5 py-1 font-mono">{r.item.studentNumber}</td>
                                        <td className="border border-gray-300 px-1.5 py-1">{r.studentName}</td>
                                        <td className="border border-gray-300 px-1.5 py-1 font-mono">{r.item.batchCode}</td>
                                        <td className="border border-gray-300 px-1.5 py-1 font-mono">{r.item.certificateId}</td>
                                        <td className="border border-gray-300 px-1.5 py-1 font-semibold">{r.grade}</td>
                                        <td className="border border-gray-300 px-1.5 py-1">{r.printable ? 'OK' : r.reason}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </main>
            )}

            {/* Documents, one per printed page */}
            {!isPreparing && !isTableMode && templateData && (
                <main className="flex flex-col items-center gap-8 p-8 print:p-0 print:gap-0">
                    {prepared.map((d, i) => (
                        <div
                            key={`${d.item.certificateId}-${d.item.studentNumber}`}
                            className="print-container bg-white shadow-lg print:shadow-none"
                            style={{ breakAfter: i < prepared.length - 1 ? 'page' : 'auto', pageBreakAfter: i < prepared.length - 1 ? 'always' : 'auto' }}
                        >
                            <CertificateLayout
                                studentName={d.studentName}
                                studentIndex={d.item.studentNumber}
                                courseName={d.courseName}
                                issueDate={d.item.issueDate}
                                certificateId={d.item.certificateId}
                                courseData={courseData}
                                batchCode={d.item.batchCode}
                                template={templateData?.success ? templateData.template : null}
                                grade={d.grade}
                                duration={courseData?.course_duration || ''}
                                completedDate={completionByBatch[d.item.batchCode] || undefined}
                            />
                        </div>
                    ))}
                </main>
            )}
        </div>
    );
}

export default function BulkPrintPage() {
    return (
        <Suspense fallback={<div className="p-8 flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Loading…</div>}>
            <BulkPrintContent />
        </Suspense>
    );
}
