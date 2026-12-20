import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { ConvocationFinalReport } from '../actions/convocation-report';
import { summarySections } from './final-report-xlsx';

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

const money = (n: number) => (Number(n) || 0).toFixed(2);

export type PaymentType = 'Fully paid' | 'Partially paid' | 'Not paid';
type BookingDetail = ConvocationFinalReport['bookings_detail'][number];

/** Payment type from the amounts (same rule as the Due Balance card), not the stored status. */
export const paymentTypeOf = (b: Pick<BookingDetail, 'paid' | 'due'>): PaymentType => {
    if ((Number(b.due) || 0) <= 0.005) return 'Fully paid';
    return (Number(b.paid) || 0) > 0 ? 'Partially paid' : 'Not paid';
};

/** Active bookings grouped by payment type, with totals per type and overall. */
export const paymentSummary = (r: ConvocationFinalReport) => {
    const order: PaymentType[] = ['Fully paid', 'Partially paid', 'Not paid'];
    const active = (r.bookings_detail || []).filter(b => b.active);
    const groups = order.map(type => {
        const rows = active
            .filter(b => paymentTypeOf(b) === type)
            .sort((a, b) => String(a.student_number).localeCompare(String(b.student_number)));
        return {
            type,
            rows,
            payable: rows.reduce((s, b) => s + (Number(b.payable) || 0), 0),
            paid: rows.reduce((s, b) => s + (Number(b.paid) || 0), 0),
            due: rows.reduce((s, b) => s + Math.max(0, Number(b.due) || 0), 0),
        };
    });
    return {
        groups,
        payable: groups.reduce((s, g) => s + g.payable, 0),
        paid: groups.reduce((s, g) => s + g.paid, 0),
        due: groups.reduce((s, g) => s + g.due, 0),
    };
};

/** A4 landscape management report: overview, then the summary sections. */
export const buildFinalReportPdf = (r: ConvocationFinalReport): jsPDF => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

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

    // Payment summary on its own page: totals per payment type, then the students of each type
    const pay = paymentSummary(r);
    doc.addPage();
    y = heading(doc, 'Payment Summary', MARGIN + 4, 14);
    autoTable(doc, {
        startY: y + 2,
        head: [['Payment type', 'Bookings', 'Payable (LKR)', 'Paid (LKR)', 'Due (LKR)']],
        body: [
            ...pay.groups.map(g => [g.type, g.rows.length, money(g.payable), money(g.paid), money(g.due)]),
            ['Total', pay.groups.reduce((a, g) => a + g.rows.length, 0), money(pay.payable), money(pay.paid), money(pay.due)],
        ].map(row => row.map(pdfCell)),
        styles: { fontSize: 9.5 },
        headStyles: { fillColor: HEAD_COLOR },
        margin: { left: MARGIN, right: MARGIN },
        columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' } },
        didParseCell: d => { if (d.section === 'body' && d.row.raw && (d.row.raw as unknown[])[0] === 'Total') d.cell.styles.fontStyle = 'bold'; },
    });
    y = lastY(doc, y) + 8;

    for (const g of pay.groups) {
        y = heading(doc, `${g.type} (${g.rows.length})`, y);
        autoTable(doc, {
            startY: y,
            head: [['#', 'Ref', 'Ceremony No', 'Student', 'Name on certificate', 'Session', 'Package', 'Payable', 'Paid', 'Due']],
            body: g.rows.length
                ? g.rows.map((b, i) => [i + 1, b.reference_number, b.ceremony_number || '-', b.student_number, b.name_on_certificate || '-',
                    `S${b.session}`, b.package_name, money(b.payable), money(b.paid), money(Math.max(0, b.due))].map(pdfCell))
                : [[{ content: 'None', colSpan: 10 }]],
            styles: { fontSize: 8 },
            headStyles: { fillColor: HEAD_COLOR },
            margin: { left: MARGIN, right: MARGIN },
            columnStyles: { 0: { cellWidth: 9 }, 7: { halign: 'right' }, 8: { halign: 'right' }, 9: { halign: 'right' } },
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
