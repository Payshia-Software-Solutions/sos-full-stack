import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx-js-style';
import type { ConvocationFinalReport, StudentListRow } from '../actions/convocation-report';

/** Certificate grading scale (same as the certificate print page and result-view), highest first. */
const GRADES: [number, string][] = [
    [90, 'A+'], [80, 'A'], [75, 'A-'], [70, 'B+'], [65, 'B'], [60, 'B-'],
    [55, 'C+'], [45, 'C'], [40, 'C-'], [35, 'D+'], [30, 'D'],
];

export const gradeFor = (result: number): string => GRADES.find(([min]) => result >= min)?.[1] ?? 'E';

/** Grade position: 0 for A+, larger for lower grades. */
const gradeRank = (result: number) => {
    const i = GRADES.findIndex(([min]) => result >= min);
    return i === -1 ? GRADES.length : i;
};

const isMerit = (r: StudentListRow) => r.medals.some(m => m.trim().toLowerCase().startsWith('merit'));
const refNumber = (r: StudentListRow) => Number(r.reference_number) || 0;

export interface StudentListBatch {
    parent_course_name: string;
    course_code: string;
    batch_name: string | null;
    /** false for workshops: participation only, no grade, listed by booking id. */
    graded: boolean;
    rows: StudentListRow[];
}

/** Course list order: Advanced Course first, Certificate Course in Pharmacy Practice second, the rest after. */
const courseRank = (name: string) =>
    /^advanced course/i.test(name) ? 0 : /^certificate course in pharmacy practice/i.test(name) ? 1 : 2;

const isWorkshop = (courseName: string | null) => /workshop/i.test(courseName ?? '');

/** Grade column text: "-" for an ungraded (workshop) batch. */
export const gradeCell = (b: StudentListBatch, r: StudentListRow) => (b.graded ? gradeFor(r.result) : '-');

/**
 * One list per course batch. In each: merit medal holders first (highest result first),
 * then grade by grade (A+ first), and within a grade the earliest booking id first.
 */
export const studentListByBatch = (list: StudentListRow[]): StudentListBatch[] => {
    const batches = new Map<string, StudentListBatch>();
    for (const r of list) {
        const key = `${r.parent_course_name ?? ''}|${r.course_code}`;
        const b = batches.get(key) ?? { parent_course_name: r.parent_course_name ?? '(no course)', course_code: r.course_code, batch_name: r.batch_name, graded: !isWorkshop(r.parent_course_name), rows: [] };
        b.rows.push(r);
        batches.set(key, b);
    }
    const ordered = [...batches.values()].sort((a, b) =>
        courseRank(a.parent_course_name) - courseRank(b.parent_course_name)
        || a.parent_course_name.localeCompare(b.parent_course_name)
        || String(a.course_code).localeCompare(String(b.course_code), undefined, { numeric: true }));
    for (const b of ordered) {
        if (!b.graded) { b.rows.sort((x, y) => refNumber(x) - refNumber(y)); continue; }
        b.rows.sort((x, y) => {
            const mx = isMerit(x), my = isMerit(y);
            if (mx !== my) return mx ? -1 : 1;
            if (mx) return y.result - x.result || refNumber(x) - refNumber(y);
            return gradeRank(x.result) - gradeRank(y.result) || refNumber(x) - refNumber(y);
        });
    }
    return ordered;
};

const HEAD = ['#', 'Booking ID', 'Student ID', 'Name on Certificate', 'Result %', 'Grade', 'Medal', 'Session'];
const cells = (b: StudentListBatch, r: StudentListRow, i: number): (string | number)[] => [
    i + 1, r.reference_number, r.student_number, r.name_on_certificate ?? '', b.graded ? Number(r.result).toFixed(2) : '-',
    gradeCell(b, r), r.medals.join(', '), String(r.session ?? ''),
];
const batchTitle = (b: StudentListBatch) => `${b.parent_course_name} | ${b.course_code}${b.batch_name ? ` - ${b.batch_name}` : ''}`;

/** A4 PDF: one batch per page (or more pages when long). */
export const buildStudentListPdf = (r: ConvocationFinalReport): jsPDF => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const batches = studentListByBatch(r.student_list ?? []);
    if (batches.length === 0) {
        doc.setFontSize(14);
        doc.text('Final Student List', 14, 18);
        doc.setFontSize(10);
        doc.text('No students.', 14, 28);
    }
    batches.forEach((b, n) => {
        if (n > 0) doc.addPage();
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(14);
        doc.text('Final Student List', 14, 16);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.text(r.overview.convocation_name, 14, 22);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text(`${batchTitle(b)} (${b.rows.length})`, 14, 30);
        autoTable(doc, {
            startY: 34,
            head: [HEAD],
            body: b.rows.map((row, i) => cells(b, row, i)),
            styles: { fontSize: 8 },
            headStyles: { fillColor: [15, 118, 110] },
            margin: { left: 14, right: 14 },
        });
    });
    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
        doc.setPage(i);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        const h = doc.internal.pageSize.getHeight();
        doc.text(`Generated ${r.overview.generated_at}`, 14, h - 8);
        doc.text(`Page ${i} of ${pages}`, doc.internal.pageSize.getWidth() - 14, h - 8, { align: 'right' });
    }
    return doc;
};

const HEAD_STYLE = { font: { bold: true, color: { rgb: 'FFFFFF' } }, fill: { patternType: 'solid', fgColor: { rgb: '0F766E' } } };

/** Excel: one sheet per batch, named by batch code. */
export const buildStudentListWorkbook = (r: ConvocationFinalReport): XLSX.WorkBook => {
    const wb = XLSX.utils.book_new();
    const batches = studentListByBatch(r.student_list ?? []);
    if (batches.length === 0) {
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['No students.']]), 'No students');
        return wb;
    }
    const used = new Set<string>();
    for (const b of batches) {
        const ws = XLSX.utils.aoa_to_sheet([
            [batchTitle(b)],
            HEAD,
            ...b.rows.map((row, i) => { const c = cells(b, row, i); if (b.graded) c[4] = Number(row.result); return c; }),
        ]);
        ws.A1.s = { font: { bold: true, sz: 13, color: { rgb: '0F766E' } } };
        HEAD.forEach((_, c) => { ws[XLSX.utils.encode_cell({ r: 1, c })].s = HEAD_STYLE; });
        if (b.graded) for (let i = 0; i < b.rows.length; i++) ws[XLSX.utils.encode_cell({ r: i + 2, c: 4 })].z = '0.00';
        ws['!cols'] = [5, 11, 12, 34, 9, 7, 26, 8].map(wch => ({ wch }));
        ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 1, c: 0 }, e: { r: b.rows.length + 1, c: HEAD.length - 1 } }) };
        // Sheet names: max 31 chars, no []:*?/\ and unique
        const base = String(b.course_code || 'Batch').replace(/[[\]:*?/\\]/g, '-').slice(0, 28);
        let name = base;
        for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base}-${n}`;
        used.add(name.toLowerCase());
        XLSX.utils.book_append_sheet(wb, ws, name);
    }
    return wb;
};
