'use client';

import { useRef, useState } from 'react';
import * as XLSX from 'xlsx-js-style';
import { FileBarChart, FileSpreadsheet, FileText, ListOrdered, Loader2, Mic, type LucideIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { LoadingProgress } from '@/components/admin/ui';
import { finalReportLoadKey, getFinalReport, type ConvocationFinalReport } from '@/lib/actions/convocation-report';
import { buildFinalReportPdf } from '@/lib/convocation/final-report-pdf';
import { buildFinalReportWorkbook } from '@/lib/convocation/final-report-xlsx';
import { buildStudentListPdf, buildStudentListWorkbook } from '@/lib/convocation/final-student-list';
import { buildPodiumListPdf } from '@/lib/convocation/podium-list';

type Format = 'pdf' | 'xlsx';
type Kind = 'summary' | 'students' | 'podium';

const REPORTS: { kind: Kind; title: string; description: string; icon: LucideIcon; formats: Format[]; bySession: boolean }[] = [
    { kind: 'summary', title: 'Summary report', description: 'Bookings, payments, packages and medals of the whole ceremony.', icon: FileBarChart, formats: ['pdf', 'xlsx'], bySession: false },
    { kind: 'students', title: 'Student list', description: 'Every student in the final order, by course.', icon: ListOrdered, formats: ['pdf', 'xlsx'], bySession: true },
    { kind: 'podium', title: 'Podium list', description: 'Names in large text, to read out on the day.', icon: Mic, formats: ['pdf'], bySession: true },
];

const save = (report: ConvocationFinalReport, id: string, kind: Kind, format: Format, session?: number) => {
    const name = kind === 'summary'
        ? `convocation-final-report-${id}.${format}`
        : `convocation-${kind === 'podium' ? 'podium' : 'student'}-list-${id}-session-${session}.${format}`;
    if (kind === 'podium') buildPodiumListPdf(report, session).save(name);
    else if (kind === 'students') {
        if (format === 'pdf') buildStudentListPdf(report, session).save(name);
        else XLSX.writeFile(buildStudentListWorkbook(report, session), name);
    } else if (format === 'pdf') buildFinalReportPdf(report).save(name);
    else XLSX.writeFile(buildFinalReportWorkbook(report), name);
};

/** "Final report" button: a popup that lists the reports of a convocation, each with its PDF and Excel download. */
export function FinalReportButton({ convocationId, sessionCount = 1, size = 'sm' }: { convocationId: string; sessionCount?: number; size?: 'sm' | 'default' }) {
    const [open, setOpen] = useState(false);
    /** The download that is being prepared */
    const [busy, setBusy] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    // The data takes long to load, so downloads from one opening of the popup share it
    const report = useRef<Promise<ConvocationFinalReport> | null>(null);
    const sessions = Array.from({ length: Math.max(1, Number(sessionCount) || 1) }, (_, i) => i + 1);

    const changeOpen = (next: boolean) => {
        if (next) report.current = null;
        setError(null);
        setOpen(next);
    };

    const download = async (key: string, kind: Kind, format: Format, session?: number) => {
        setBusy(key);
        setError(null);
        try {
            report.current ??= getFinalReport(convocationId);
            setLoading(true);
            const data = await report.current;
            setLoading(false);
            save(data, convocationId, kind, format, session);
        } catch (e) {
            report.current = null;
            setError((e as Error).message || 'The report was not made. Try again.');
        } finally {
            setLoading(false);
            setBusy(null);
        }
    };

    const buttons = (kind: Kind, title: string, formats: Format[], session?: number) => (
        <div className="flex shrink-0 gap-2">
            {formats.map((format) => {
                const key = `${kind}-${session ?? 'all'}-${format}`;
                const Icon = busy === key ? Loader2 : format === 'pdf' ? FileText : FileSpreadsheet;
                const label = format === 'pdf' ? 'PDF' : 'Excel';
                return (
                    <Button key={format} variant="outline" size="sm" className="w-[5.5rem]" disabled={busy !== null}
                        aria-label={`${title}${session ? `, session ${session}` : ''}: ${label}`}
                        onClick={() => download(key, kind, format, session)}>
                        <Icon className={busy === key ? 'mr-2 h-4 w-4 animate-spin' : 'mr-2 h-4 w-4'} />{label}
                    </Button>
                );
            })}
        </div>
    );

    return (
        <Dialog open={open} onOpenChange={changeOpen}>
            <DialogTrigger asChild>
                <Button variant="outline" size={size}>
                    {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileBarChart className="mr-2 h-4 w-4" />}
                    Final report
                </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[90vh] gap-0 overflow-y-auto bg-card p-0 sm:max-w-xl">
                <DialogHeader className="border-b px-6 py-4 pr-12 text-left">
                    <DialogTitle>Download reports</DialogTitle>
                    <DialogDescription>Choose a report and its format.</DialogDescription>
                </DialogHeader>
                <ul className="divide-y px-6">
                    {REPORTS.map(({ kind, title, description, icon: Icon, formats, bySession }) => (
                        <li key={kind} className="flex items-start gap-3 py-4">
                            <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
                            <div className="min-w-0 flex-1 space-y-3">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div className="min-w-0 flex-1 basis-48">
                                        <p className="text-sm font-medium">{title}</p>
                                        <p className="text-xs text-muted-foreground">{description}</p>
                                    </div>
                                    {!bySession && buttons(kind, title, formats)}
                                </div>
                                {bySession && sessions.map((session) => (
                                    <div key={session} className="flex items-center justify-between gap-3">
                                        <span className="text-sm">Session {session}</span>
                                        {buttons(kind, title, formats, session)}
                                    </div>
                                ))}
                            </div>
                        </li>
                    ))}
                </ul>
                <div className="min-h-11 border-t px-6 py-3 text-xs" aria-live="polite">
                    {loading ? <LoadingProgress loadKey={finalReportLoadKey(convocationId)} title="Loading the data" description="The next downloads from this popup are faster." /> : error ? <span className="text-destructive" role="alert">{error}</span>
                        : <span className="text-muted-foreground">{busy ? 'Making the file.' : 'The file is saved to your downloads.'}</span>}
                </div>
            </DialogContent>
        </Dialog>
    );
}
