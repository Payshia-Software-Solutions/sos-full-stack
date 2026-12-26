import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { ConvocationFinalReport, StudentListRow } from '../actions/convocation-report';
import { forSession, studentListByCourse, type StudentListCourse } from './final-student-list';

/** Podium list: the final student list order, read out at the ceremony. */
export const PODIUM_HEAD = ['#', 'Ceremony #', 'Student #', 'Name', 'Mark'];

export const podiumRows = (b: StudentListCourse): (string | number)[][] =>
    b.rows.map((r, i) => [
        i + 1,
        r.ceremony_number || '-',
        r.student_number,
        r.name_with_initials?.trim() || r.name_on_certificate || '',
        '', // Mark: an empty box drawn in the PDF, ticked by hand
    ]);

/** The student list sections: each booking already appears once (see studentListByCourse). */
export const podiumSections = (list: StudentListRow[], cutoff?: string | null): StudentListCourse[] =>
    studentListByCourse(list, cutoff);

/** A4 portrait PDF, one section per page, large text for reading at the podium. */
export const buildPodiumListPdf = (r: ConvocationFinalReport, session?: number): jsPDF => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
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
            columnStyles: { 0: { cellWidth: 14 }, 1: { cellWidth: 36, fontStyle: 'bold' }, 2: { cellWidth: 34 }, 4: { cellWidth: 18 } },
            didDrawCell: (data) => {
                if (data.section !== 'body' || data.column.index !== 4) return;
                const size = 6;
                doc.setDrawColor(0);
                doc.setLineWidth(0.4);
                doc.rect(data.cell.x + (data.cell.width - size) / 2, data.cell.y + (data.cell.height - size) / 2, size, size);
            },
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
