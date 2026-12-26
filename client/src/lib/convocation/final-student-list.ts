import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx-js-style';
import type { ConvocationFinalReport, StudentListRow } from '../actions/convocation-report';
import { compareCourses, courseRank } from './final-report-xlsx';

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

/** A list row; in the Advanced + Certificate list it is the Advanced row with the Certificate row attached. */
export type StudentListEntry = StudentListRow & {
    certificate?: StudentListRow;
    /** In the Merits list: the list the student came from (course name or Advanced + Certificate). */
    list?: string;
};

const isMerit = (r: StudentListEntry) =>
    [...r.medals, ...(r.certificate?.medals ?? [])].some(m => /merit/i.test(m));
const refNumber = (r: StudentListRow) => Number(r.reference_number) || 0;

export const COMBINED_LIST = 'Advanced + Certificate';
export const MERITS_LIST = 'Merits';

export interface StudentListCourse {
    parent_course_name: string;
    /** false for workshops: participation only, no grade, listed by booking id. */
    graded: boolean;
    /** true for the Advanced + Certificate list: ordered by the Advanced result. */
    combined: boolean;
    /** true for the Merits list: merit students of every course, before all other lists. */
    merits?: boolean;
    /** true for the late bookings list: registered after the cutoff, in booking order, after all other lists. */
    late?: boolean;
    rows: StudentListEntry[];
}

const isWorkshop = (courseName: string | null) => /workshop/i.test(courseName ?? '');

/** Grade column text: "-" for an ungraded (workshop) course. */
export const gradeCell = (b: StudentListCourse, r: StudentListRow) => (b.graded ? gradeFor(r.result) : '-');

/**
 * One list per course (all its batches together). A booking with both the Advanced Course and the
 * Certificate Course goes once into the "Advanced + Certificate" list, first, and into neither course list.
 * In each list: merit medal holders first (highest result first), then grade by grade (A+ first),
 * and within a grade the earliest booking id first. The combined list uses the Advanced result.
 */
const sortedLists = (list: StudentListRow[]): StudentListCourse[] => {
    const advByRef = new Map<string, StudentListRow>();
    const certByRef = new Map<string, StudentListRow>();
    for (const r of list) {
        const rank = courseRank(r.parent_course_name);
        if (rank === 0 && !advByRef.has(r.reference_number)) advByRef.set(r.reference_number, r);
        if (rank === 1 && !certByRef.has(r.reference_number)) certByRef.set(r.reference_number, r);
    }
    const bothRefs = new Set([...advByRef.keys()].filter(ref => certByRef.has(ref)));

    const combined: StudentListCourse = { parent_course_name: COMBINED_LIST, graded: true, combined: true, rows: [] };
    bothRefs.forEach(ref => combined.rows.push({ ...advByRef.get(ref)!, certificate: certByRef.get(ref) }));

    const courses = new Map<string, StudentListCourse>();
    for (const r of list) {
        const rank = courseRank(r.parent_course_name);
        if ((rank === 0 || rank === 1) && bothRefs.has(r.reference_number)) continue;
        const key = r.parent_course_name ?? '(no course)';
        const b = courses.get(key) ?? { parent_course_name: key, graded: !isWorkshop(r.parent_course_name), combined: false, rows: [] };
        b.rows.push(r);
        courses.set(key, b);
    }
    const ordered = [
        ...(combined.rows.length ? [combined] : []),
        ...[...courses.values()].sort((a, b) => compareCourses(a.parent_course_name, b.parent_course_name)),
    ];
    for (const b of ordered) {
        if (!b.graded) { b.rows.sort((x, y) => refNumber(x) - refNumber(y)); continue; }
        b.rows.sort((x, y) => {
            const mx = isMerit(x), my = isMerit(y);
            if (mx !== my) return mx ? -1 : 1;
            if (mx) return y.result - x.result || refNumber(x) - refNumber(y);
            return gradeRank(x.result) - gradeRank(y.result) || refNumber(x) - refNumber(y);
        });
    }

    // Merit students of every course go to one Merits list at the top, and leave their course lists
    const merits: StudentListCourse = { parent_course_name: MERITS_LIST, graded: true, combined: false, merits: true, rows: [] };
    for (const b of ordered) {
        merits.rows.push(...b.rows.filter(isMerit).map(r => ({ ...r, list: b.parent_course_name })));
        b.rows = b.rows.filter(r => !isMerit(r));
    }
    merits.rows.sort((x, y) => y.result - x.result || refNumber(x) - refNumber(y));
    return [...(merits.rows.length ? [merits] : []), ...ordered.filter(b => b.rows.length > 0)];
};

export const LATE_LIST = 'Late bookings (after cutoff)';

/**
 * The final student lists. Bookings up to the cutoff (registered_at <= cutoff) use the sort order:
 * Merits, Advanced + Certificate, Advanced, Certificate, other courses. Bookings after the cutoff go
 * once each into a last "Late bookings" list, in booking order (registered_at, then booking id).
 * No cutoff: every booking is sorted.
 */
const listsWithCutoff = (list: StudentListRow[], cutoff?: string | null): StudentListCourse[] => {
    if (!cutoff) return sortedLists(list);
    const isLate = (r: StudentListRow) => !!r.registered_at && r.registered_at > cutoff;
    const lists = sortedLists(list.filter(r => !isLate(r)));

    const seen = new Set<string>();
    const lateRows: StudentListEntry[] = [];
    for (const l of sortedLists(list.filter(isLate))) {
        for (const r of l.rows) {
            if (seen.has(r.reference_number)) continue;
            seen.add(r.reference_number);
            lateRows.push({ ...r, list: r.list ?? l.parent_course_name });
        }
    }
    lateRows.sort((x, y) => (x.registered_at ?? '').localeCompare(y.registered_at ?? '') || refNumber(x) - refNumber(y));
    return lateRows.length
        ? [...lists, { parent_course_name: LATE_LIST, graded: true, combined: false, late: true, rows: lateRows }]
        : lists;
};

/**
 * Each booking appears once: in the first list it falls in (Merits first, then Advanced + Certificate, ...).
 * A booking with several courses or batches is left out of the later lists, and a list left empty is dropped.
 * Ceremony numbers follow the first appearance, so they match this list.
 */
export const studentListByCourse = (list: StudentListRow[], cutoff?: string | null): StudentListCourse[] => {
    const seen = new Set<string>();
    return listsWithCutoff(list, cutoff)
        .map(b => ({
            ...b,
            rows: b.rows.filter(r => {
                if (seen.has(r.reference_number)) return false;
                seen.add(r.reference_number);
                return true;
            }),
        }))
        .filter(b => b.rows.length > 0);
};

/** Rows of one session; no session given keeps every row. */
export const forSession = (list: StudentListRow[], session?: number) =>
    session === undefined ? list : list.filter(r => Number(r.session) === session);

const HEAD = ['#', 'Booking ID', 'Student ID', 'Name on Certificate', 'Batch', 'Result %', 'Grade', 'Medal', 'Session'];
const HEAD_COMBINED = ['#', 'Booking ID', 'Student ID', 'Name on Certificate', 'Adv. Batch', 'Adv. %', 'Adv. Grade',
    'Cert. Batch', 'Cert. %', 'Cert. Grade', 'Medals', 'Session'];

const HEAD_MERITS = ['#', 'Booking ID', 'Student ID', 'Name on Certificate', 'Course', 'Batch', 'Result %', 'Grade', 'Medal', 'Session'];

const headFor = (b: StudentListCourse) => (b.merits || b.late ? HEAD_MERITS : b.combined ? HEAD_COMBINED : HEAD);
/** Column indexes holding a result %, for the Excel number format. */
const resultCols = (b: StudentListCourse) => (b.merits || b.late ? [6] : b.combined ? [5, 8] : b.graded ? [5] : []);

const medalText = (r: StudentListEntry) => (r.certificate
    ? [...r.medals.map(m => `Adv: ${m}`), ...r.certificate.medals.map(m => `Cert: ${m}`)].join(', ')
    : r.medals.join(', '));

const cells = (b: StudentListCourse, r: StudentListEntry, i: number): (string | number)[] => {
    const base = [i + 1, r.reference_number, r.student_number, r.name_on_certificate ?? ''];
    if (b.merits || b.late) {
        const graded = !isWorkshop(r.parent_course_name);
        const batch = r.certificate ? `${r.course_code} / ${r.certificate.course_code}` : r.course_code;
        return [...base, r.list ?? r.parent_course_name ?? '', batch, graded ? Number(r.result).toFixed(2) : '-',
            graded ? gradeFor(r.result) : '-', medalText(r), String(r.session ?? '')];
    }
    if (b.combined) {
        const c = r.certificate!;
        return [...base, r.course_code, Number(r.result).toFixed(2), gradeFor(r.result),
            c.course_code, Number(c.result).toFixed(2), gradeFor(c.result), medalText(r), String(r.session ?? '')];
    }
    return [...base, r.course_code, b.graded ? Number(r.result).toFixed(2) : '-', gradeCell(b, r), r.medals.join(', '), String(r.session ?? '')];
};
const batchTitle = (b: StudentListCourse) => b.parent_course_name;

/** A4 landscape PDF: each course starts on a new page. */
export const buildStudentListPdf = (r: ConvocationFinalReport, session?: number): jsPDF => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const batches = studentListByCourse(forSession(r.student_list ?? [], session), r.overview.list_cutoff_at);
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
            head: [headFor(b)],
            body: b.rows.map((row, i) => cells(b, row, i)),
            styles: { fontSize: 8.5 },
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
    const batches = studentListByCourse(forSession(r.student_list ?? [], session), r.overview.list_cutoff_at);
    if (batches.length === 0) {
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['No students.']]), 'No students');
        return wb;
    }
    const used = new Set<string>();
    const title = `Final Student List${session !== undefined ? ` | Session ${session}` : ''}`;
    const HEAD_ROW = 3; // title, convocation, list name, then the table head (as in the PDF)
    for (const b of batches) {
        const ws = XLSX.utils.aoa_to_sheet([
            [title],
            [r.overview.convocation_name],
            [`${batchTitle(b)} (${b.rows.length})`],
            headFor(b),
            ...b.rows.map((row, i) => {
                const c = cells(b, row, i);
                // Result % as a number ("-" stays text for workshop rows)
                resultCols(b).forEach(col => { if (c[col] !== '-') c[col] = Number(c[col]); });
                return c;
            }),
        ]);
        ws.A1.s = { font: { bold: true, sz: 14 } };
        ws.A3.s = { font: { bold: true, sz: 12, color: { rgb: '0F766E' } } };
        const head = headFor(b);
        head.forEach((_, c) => { ws[XLSX.utils.encode_cell({ r: HEAD_ROW, c })].s = HEAD_STYLE; });
        for (let i = 0; i < b.rows.length; i++) {
            resultCols(b).forEach(c => {
                const cell = ws[XLSX.utils.encode_cell({ r: HEAD_ROW + 1 + i, c })];
                if (cell.t === 'n') cell.z = '0.00';
            });
        }
        ws['!cols'] = (b.merits || b.late ? [5, 11, 12, 34, 36, 16, 9, 7, 34, 8]
            : b.combined ? [5, 11, 12, 34, 10, 8, 9, 10, 8, 9, 34, 8] : [5, 11, 12, 34, 10, 9, 7, 26, 8]).map(wch => ({ wch }));
        ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: HEAD_ROW, c: 0 }, e: { r: HEAD_ROW + b.rows.length, c: head.length - 1 } }) };
        // Sheet names: max 31 chars, no []:*?/\ and unique
        const base = String(b.parent_course_name || 'Course').replace(/[[\]:*?/\\]/g, '-').slice(0, 31).trim();
        let name = base;
        for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base.slice(0, 28)}-${n}`;
        used.add(name.toLowerCase());
        XLSX.utils.book_append_sheet(wb, ws, name);
    }
    return wb;
};
