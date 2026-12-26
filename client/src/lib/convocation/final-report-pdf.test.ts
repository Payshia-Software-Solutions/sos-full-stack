import { describe, it, expect } from 'vitest';
import { buildFinalReportPdf, pdfCell, paymentSummary, paymentTypeOf } from './final-report-pdf';
import { reportFixture, emptyReportFixture } from './final-report.fixture';

describe('buildFinalReportPdf', () => {
    it('builds a PDF with at least one page', () => {
        expect(buildFinalReportPdf(reportFixture).getNumberOfPages()).toBeGreaterThanOrEqual(1);
    });

    it('builds for a convocation with no bookings', () => {
        expect(() => buildFinalReportPdf(emptyReportFixture)).not.toThrow();
    });
});

describe('payment summary', () => {
    it('classifies by amounts', () => {
        expect(paymentTypeOf({ paid: 9000, due: 0 })).toBe('Fully paid');
        expect(paymentTypeOf({ paid: 5000, due: 4000 })).toBe('Partially paid');
        expect(paymentTypeOf({ paid: 0, due: 9000 })).toBe('Not paid');
    });

    it('groups active bookings and totals match', () => {
        const s = paymentSummary(reportFixture);
        const active = reportFixture.bookings_detail.filter(b => b.active);
        expect(s.groups.reduce((a, g) => a + g.rows.length, 0)).toBe(active.length);
        expect(s.paid).toBeCloseTo(active.reduce((a, b) => a + b.paid, 0));
    });

    it('prints the payment summary page', () => {
        expect(buildFinalReportPdf(reportFixture).output()).toContain('Payment Summary');
    });
});

describe('pdfCell', () => {
    it('adds thousand separators to amounts and counts', () => {
        expect(pdfCell('7404200.00')).toBe('7,404,200.00');
        expect(pdfCell(1250)).toBe('1,250');
        expect(pdfCell('Session 1')).toBe('Session 1');
        expect(pdfCell('')).toBe('');
    });
});

describe('PDF without the student medal list', () => {
    it('does not print student rows', () => {
        const pdf = buildFinalReportPdf(reportFixture).output();
        expect(pdf).not.toContain('Medal List');
        expect(pdf).toContain('Medals by batch');
    });
});

describe('summary PDF orientation', () => {
    it('prints every page landscape', () => {
        const doc = buildFinalReportPdf(reportFixture);
        for (let i = 1; i <= doc.getNumberOfPages(); i++) {
            doc.setPage(i);
            expect(doc.internal.pageSize.getWidth()).toBeGreaterThan(doc.internal.pageSize.getHeight());
        }
    });
});
