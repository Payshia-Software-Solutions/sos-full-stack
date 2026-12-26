'use client';

import { Fragment, useState } from 'react';
import * as XLSX from 'xlsx-js-style';
import { FileBarChart, FileSpreadsheet, FileText, Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from '@/hooks/use-toast';
import { getFinalReport } from '@/lib/actions/convocation-report';
import { buildFinalReportPdf } from '@/lib/convocation/final-report-pdf';
import { buildFinalReportWorkbook } from '@/lib/convocation/final-report-xlsx';
import { buildStudentListPdf, buildStudentListWorkbook } from '@/lib/convocation/final-student-list';
import { buildPodiumListPdf } from '@/lib/convocation/podium-list';

/** "Final report" menu: downloads the convocation's management summary as PDF or Excel. */
export function FinalReportButton({ convocationId, sessionCount = 1, size = 'sm' }: { convocationId: string; sessionCount?: number; size?: 'sm' | 'default' }) {
    const [busy, setBusy] = useState(false);
    const sessions = Array.from({ length: Math.max(1, Number(sessionCount) || 1) }, (_, i) => i + 1);

    const download = async (format: 'pdf' | 'xlsx', kind: 'summary' | 'students' | 'podium' = 'summary', session?: number) => {
        setBusy(true);
        try {
            const report = await getFinalReport(convocationId);
            const name = kind === 'summary'
                ? `convocation-final-report-${convocationId}.${format}`
                : `convocation-${kind === 'podium' ? 'podium' : 'student'}-list-${convocationId}-session-${session}.${format}`;
            if (kind === 'podium') buildPodiumListPdf(report, session).save(name);
            else if (kind === 'students') {
                if (format === 'pdf') buildStudentListPdf(report, session).save(name);
                else XLSX.writeFile(buildStudentListWorkbook(report, session), name);
            } else if (format === 'pdf') buildFinalReportPdf(report).save(name);
            else XLSX.writeFile(buildFinalReportWorkbook(report), name);
        } catch (e) {
            toast({ variant: 'destructive', title: 'Final report failed', description: (e as Error).message });
        } finally {
            setBusy(false);
        }
    };

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="outline" size={size} disabled={busy}>
                    {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileBarChart className="mr-2 h-4 w-4" />}
                    Final report
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                <DropdownMenuLabel>Summary report</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => download('pdf')}><FileText className="mr-2 h-4 w-4" />PDF</DropdownMenuItem>
                <DropdownMenuItem onClick={() => download('xlsx')}><FileSpreadsheet className="mr-2 h-4 w-4" />Excel</DropdownMenuItem>
                {sessions.map(n => (
                    <Fragment key={n}>
                        <DropdownMenuSeparator />
                        <DropdownMenuLabel>Student list: Session {n}</DropdownMenuLabel>
                        <DropdownMenuItem onClick={() => download('pdf', 'students', n)}><FileText className="mr-2 h-4 w-4" />PDF</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => download('xlsx', 'students', n)}><FileSpreadsheet className="mr-2 h-4 w-4" />Excel</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => download('pdf', 'podium', n)}><FileText className="mr-2 h-4 w-4" />Podium list (PDF)</DropdownMenuItem>
                    </Fragment>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
