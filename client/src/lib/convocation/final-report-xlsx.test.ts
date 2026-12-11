import { describe, it, expect } from 'vitest';
import { summaryRows, buildFinalReportWorkbook } from './final-report-xlsx';
import { reportFixture, emptyReportFixture } from './final-report.fixture';

const SECTIONS = ['Overview', 'Bookings', 'Finance', 'Packages', 'Items to arrange', 'Medals', 'Courses'];

const sectionOrder = (rows: (string | number)[][]) =>
    rows.filter(r => r.length === 1 && SECTIONS.includes(String(r[0]))).map(r => r[0]);

describe('summaryRows', () => {
    it('has key figures and all sections in order', () => {
        const rows = summaryRows(reportFixture);
        expect(rows).toContainEqual(['Total active bookings', 3]);
        expect(rows).toContainEqual(['Due (LKR)', '1500.00']);
        // Session 1, Session 2, Total
        expect(rows).toContainEqual(['Garlands', 2, 2, 2]);
        expect(sectionOrder(rows)).toEqual(SECTIONS);
    });

    it('keeps every section for a convocation with no bookings', () => {
        expect(sectionOrder(summaryRows(emptyReportFixture))).toEqual(SECTIONS);
    });
});

describe('buildFinalReportWorkbook', () => {
    it('has Summary, Bookings and Medals sheets', () => {
        expect(buildFinalReportWorkbook(reportFixture).SheetNames).toEqual(['Summary', 'Bookings', 'Medals']);
        expect(buildFinalReportWorkbook(emptyReportFixture).SheetNames).toEqual(['Summary', 'Bookings', 'Medals']);
    });
});
