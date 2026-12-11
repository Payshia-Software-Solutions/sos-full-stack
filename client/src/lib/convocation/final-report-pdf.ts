import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { ConvocationFinalReport } from '../actions/convocation-report';
import { summarySections, sortMedalList } from './final-report-xlsx';

const MARGIN = 14;

/** PDF display only: thousand separators on numbers and on "1234.00"-style amounts. */
export const pdfCell = (v: string | number): string | number => {
    if (typeof v === 'number') return v.toLocaleString('en-US');
    if (/^-?\d+\.\d{2}$/.test(v)) return Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return v;
};
const HEAD_COLOR: [number, number, number] = [15, 118, 110];

/** Y position after the last table drawn (jspdf-autotable stores it on the doc). */
const lastY = (doc: jsPDF, fallback: number) =>
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? fallback);

/** Start a heading at y, moving to a new page when too little room is left. */
const heading = (doc: jsPDF, text: string, y: number, size = 12): number => {
    if (y > doc.internal.pageSize.getHeight() - 40) {
        doc.addPage();
        y = MARGIN + 4;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(size);
    doc.text(text, MARGIN, y);
    return y + 3;
};

/** A4 management report: overview, summary sections, then the medal list grouped by medal. */
export const buildFinalReportPdf = (r: ConvocationFinalReport): jsPDF => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('Convocation Final Report', MARGIN, 18);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(r.overview.convocation_name, MARGIN, 25);
    let y = 32;

    const sections = summarySections(r).filter(s => s.title !== 'Overview');
    const overview = summarySections(r).find(s => s.title === 'Overview')!;
    autoTable(doc, { startY: y, body: overview.body.map(row => row.map(pdfCell)), theme: 'plain', styles: { fontSize: 9 }, columnStyles: { 0: { fontStyle: 'bold', cellWidth: 45 } } });
    y = lastY(doc, y) + 8;

    for (const s of sections) {
        y = heading(doc, s.title, y);
        autoTable(doc, {
            startY: y,
            head: [s.head],
            body: s.body.length ? s.body.map(row => row.map(pdfCell)) : [[{ content: 'None', colSpan: s.head.length }]],
            styles: { fontSize: 8.5 },
            headStyles: { fillColor: HEAD_COLOR },
            margin: { left: MARGIN, right: MARGIN },
            didParseCell: d => { if (d.section === 'body' && d.row.raw && (d.row.raw as unknown[])[0] === 'Total') d.cell.styles.fontStyle = 'bold'; },
        });
        y = lastY(doc, y) + 8;
    }

    // Medal list, one table per medal type
    doc.addPage();
    y = heading(doc, 'Medal List', MARGIN + 4, 14) + 3;
    if (r.medal_list.length === 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.text('No medals.', MARGIN, y + 4);
    }
    // One table per medal + course + batch, highest result first (sortMedalList order)
    const groups = new Map<string, ConvocationFinalReport['medal_list']>();
    sortMedalList(r.medal_list).forEach(m => {
        const key = `${m.medal_name} | ${m.parent_course_name ?? ''} | ${m.course_code}`;
        groups.set(key, [...(groups.get(key) ?? []), m]);
    });
    for (const rows of groups.values()) {
        const f = rows[0];
        const batch = f.batch_name ? `${f.course_code} (${f.batch_name})` : f.course_code;
        y = heading(doc, `${f.medal_name} | ${f.parent_course_name ?? ''} | ${batch} (${rows.length})`, y, 10);
        autoTable(doc, {
            startY: y,
            head: [['#', 'Ref', 'Student ID', 'Name on Certificate', 'Course', 'Batch', 'Result %', 'Sess']],
            body: rows.map((m, i) => [
                i + 1, m.reference_number, m.student_number, m.name_on_certificate ?? '', m.parent_course_name ?? '',
                m.course_code, Number(m.result).toFixed(2), String(m.session ?? ''),
            ]),
            styles: { fontSize: 7.5 },
            headStyles: { fillColor: HEAD_COLOR },
            margin: { left: MARGIN, right: MARGIN },
        });
        y = lastY(doc, y) + 8;
    }

    // Footer on every page
    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
        doc.setPage(i);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        const h = doc.internal.pageSize.getHeight();
        doc.text(`Generated ${r.overview.generated_at}`, MARGIN, h - 8);
        doc.text(`Page ${i} of ${pages}`, doc.internal.pageSize.getWidth() - MARGIN, h - 8, { align: 'right' });
    }
    return doc;
};
