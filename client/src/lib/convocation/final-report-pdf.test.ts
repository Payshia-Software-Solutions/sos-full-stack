import { describe, it, expect } from 'vitest';
import { buildFinalReportPdf } from './final-report-pdf';
import { reportFixture, emptyReportFixture } from './final-report.fixture';

describe('buildFinalReportPdf', () => {
    it('builds a PDF with at least one page', () => {
        expect(buildFinalReportPdf(reportFixture).getNumberOfPages()).toBeGreaterThanOrEqual(1);
    });

    it('builds for a convocation with no bookings', () => {
        expect(() => buildFinalReportPdf(emptyReportFixture)).not.toThrow();
    });
});
