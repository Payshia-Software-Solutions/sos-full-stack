import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx-js-style';
import type { ConvocationFinalReport, StudentListRow } from '../actions/convocation-report';
import { compareCourses } from './final-report-xlsx';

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

export interface StudentListCourse {
    parent_course_name: string;
    /** false for workshops: participation only, no grade, listed by booking id. */
    graded: boolean;
    rows: StudentListRow[];
}

const isWorkshop = (courseName: string | null) => /workshop/i.test(courseName ?? '');

/** Grade column text: "-" for an ungraded (workshop) course. */
export const gradeCell = (b: StudentListCourse, r: StudentListRow) => (b.graded ? gradeFor(r.result) : '-');

/**
 * One list per course (all its batches together). In each: merit medal holders first (highest result first),
 * then grade by grade (A+ first), and within a grade the earliest booking id first.
 */
export const studentListByCourse = (list: StudentListRow[]): StudentListCourse[] => {
    const courses = new Map<string, StudentListCourse>();
    for (const r of list) {
        const key = r.parent_course_name ?? '(no course)';
        const b = courses.get(key) ?? { parent_course_name: key, graded: !isWorkshop(r.parent_course_name), rows: [] };
        b.rows.push(r);
        courses.set(key, b);
    }
    const ordered = [...courses.values()].sort((a, b) => compareCourses(a.parent_course_name, b.parent_course_name));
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

/** Rows of one session; no session given keeps every row. */
export const forSession = (list: StudentListRow[], session?: number) =>
    session === undefined ? list : list.filter(r => Number(r.session) === session);

const HEAD = ['#', 'Booking ID', 'Student ID', 'Name on Certificate', 'Batch', 'Result %', 'Grade', 'Medal', 'Session'];
const cells = (b: StudentListCourse, r: StudentListRow, i: number): (string | number)[] => [
    i + 1, r.reference_number, r.student_number, r.name_on_certificate ?? '', r.course_code, b.graded ? Number(r.result).toFixed(2) : '-',
    gradeCell(b, r), r.medals.join(', '), String(r.session ?? ''),
];
const batchTitle = (b: StudentListCourse) => b.parent_course_name;

/** A4 PDF: each course starts on a new page. */
export const buildStudentListPdf = (r: ConvocationFinalReport, session?: number): jsPDF => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const batches = studentListByCourse(forSession(r.student_list ?? [], session));
    if (batches.length === 0) {
        doc.setFontSize(14);
        doc.text(`Final Student List${session !== undefined ? ` | Session ${session}` : ''}`, 14, 18);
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
        doc.text(`${r.overview.convocation_name}${session !== undefined ? ` | Session ${session}` : ''}`, 14, 22);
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

/** Excel: one sheet per course, named by course name. */
export const buildStudentListWorkbook = (r: ConvocationFinalReport, session?: number): XLSX.WorkBook => {
    const wb = XLSX.utils.book_new();
    const batches = studentListByCourse(forSession(r.student_list ?? [], session));
    if (batches.length === 0) {
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['No students.']]), 'No students');
        return wb;
    }
    const used = new Set<string>();
    for (const b of batches) {
        const ws = XLSX.utils.aoa_to_sheet([
            [batchTitle(b)],
            HEAD,
            ...b.rows.map((row, i) => { const c = cells(b, row, i); if (b.graded) c[5] = Number(row.result); return c; }),
        ]);
        ws.A1.s = { font: { bold: true, sz: 13, color: { rgb: '0F766E' } } };
        HEAD.forEach((_, c) => { ws[XLSX.utils.encode_cell({ r: 1, c })].s = HEAD_STYLE; });
        if (b.graded) for (let i = 0; i < b.rows.length; i++) ws[XLSX.utils.encode_cell({ r: i + 2, c: 5 })].z = '0.00';
        ws['!cols'] = [5, 11, 12, 34, 10, 9, 7, 26, 8].map(wch => ({ wch }));
        ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 1, c: 0 }, e: { r: b.rows.length + 1, c: HEAD.length - 1 } }) };
        // Sheet names: max 31 chars, no []:*?/\ and unique
        const base = String(b.parent_course_name || 'Course').replace(/[[\]:*?/\\]/g, '-').slice(0, 31).trim();
        let name = base;
        for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base.slice(0, 28)}-${n}`;
        used.add(name.toLowerCase());
        XLSX.utils.book_append_sheet(wb, ws, name);
    }
    return wb;
};
