import { describe, it, expect } from 'vitest';
import { buildFinalReportPdf, pdfCell } from './final-report-pdf';
import { reportFixture, emptyReportFixture } from './final-report.fixture';

describe('buildFinalReportPdf', () => {
    it('builds a PDF with at least one page', () => {
        expect(buildFinalReportPdf(reportFixture).getNumberOfPages()).toBeGreaterThanOrEqual(1);
    });

    it('builds for a convocation with no bookings', () => {
        expect(() => buildFinalReportPdf(emptyReportFixture)).not.toThrow();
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
