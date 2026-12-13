import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { ConvocationFinalReport, StudentListRow } from '../actions/convocation-report';
import { forSession, medalText, studentListByCourse, type StudentListCourse } from './final-student-list';

/** Podium list: the final student list order, read out at the ceremony. */
export const PODIUM_HEAD = ['#', 'Ceremony No', 'Student No', 'Name with Initials', 'Course', 'Medal'];

export const podiumRows = (b: StudentListCourse): (string | number)[][] =>
    b.rows.map((r, i) => [
        i + 1,
        r.ceremony_number || '-',
        r.student_number,
        r.name_with_initials?.trim() || r.name_on_certificate || '',
        r.certificate ? `${r.parent_course_name ?? ''} + ${r.certificate.parent_course_name ?? ''}` : r.parent_course_name ?? '',
        medalText(r),
    ]);

/**
 * The student list sections, but a Merits student is read only once: under Merits.
 * Their rows are removed from the later lists, and a list left empty is dropped.
 */
export const podiumSections = (list: StudentListRow[], cutoff?: string | null): StudentListCourse[] => {
    const sections = studentListByCourse(list, cutoff);
    const meritRefs = new Set(sections.filter(b => b.merits).flatMap(b => b.rows.map(r => r.reference_number)));
    return sections
        .map(b => (b.merits ? b : { ...b, rows: b.rows.filter(r => !meritRefs.has(r.reference_number)) }))
        .filter(b => b.rows.length > 0);
};

/** A4 landscape PDF, one section per page, large text for reading at the podium. */
export const buildPodiumListPdf = (r: ConvocationFinalReport, session?: number): jsPDF => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const subtitle = `${r.overview.convocation_name}${session !== undefined ? ` | Session ${session}` : ''}`;
    const sections = podiumSections(forSession(r.student_list ?? [], session), r.overview.list_cutoff_at);
    if (sections.length === 0) {
        doc.setFontSize(16);
        doc.text('Podium List', 14, 18);
        doc.setFontSize(11);
        doc.text(subtitle, 14, 25);
        doc.text('No students.', 14, 35);
    }
    sections.forEach((b, n) => {
        if (n > 0) doc.addPage();
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(16);
        doc.text('Podium List', 14, 16);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(11);
        doc.text(subtitle, 14, 23);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(13);
        doc.text(`${b.parent_course_name} (${b.rows.length})`, 14, 32);
        autoTable(doc, {
            startY: 36,
            head: [PODIUM_HEAD],
            body: podiumRows(b),
            styles: { fontSize: 12, cellPadding: 2.5 },
            headStyles: { fillColor: [15, 118, 110] },
            columnStyles: { 0: { cellWidth: 12 }, 1: { cellWidth: 28, fontStyle: 'bold' }, 2: { cellWidth: 30 } },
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
