'use client';

import { useState } from 'react';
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

/** "Final report" menu: downloads the convocation's management summary as PDF or Excel. */
export function FinalReportButton({ convocationId, size = 'sm' }: { convocationId: string; size?: 'sm' | 'default' }) {
    const [busy, setBusy] = useState(false);

    const download = async (format: 'pdf' | 'xlsx', kind: 'summary' | 'students' = 'summary') => {
        setBusy(true);
        try {
            const report = await getFinalReport(convocationId);
            const name = `convocation-${kind === 'summary' ? 'final-report' : 'student-list'}-${convocationId}.${format}`;
            if (kind === 'students') {
                if (format === 'pdf') buildStudentListPdf(report).save(name);
                else XLSX.writeFile(buildStudentListWorkbook(report), name);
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
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Final student list</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => download('pdf', 'students')}><FileText className="mr-2 h-4 w-4" />PDF</DropdownMenuItem>
                <DropdownMenuItem onClick={() => download('xlsx', 'students')}><FileSpreadsheet className="mr-2 h-4 w-4" />Excel</DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
