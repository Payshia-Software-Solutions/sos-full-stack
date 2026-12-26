import { describe, it, expect } from 'vitest';
import { summaryRows, buildFinalReportWorkbook, sortMedalList } from './final-report-xlsx';
import { reportFixture, emptyReportFixture } from './final-report.fixture';

const SECTIONS = ['Overview', 'Bookings', 'Finance', 'Packages', 'Items to arrange', 'Medals', 'Medals by course', 'Medals by batch', 'Courses'];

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

describe('sortMedalList', () => {
    it('keeps medal groups and puts the highest result first in each', () => {
        const m = (medal_name: string, result: number) => ({ ...reportFixture.medal_list[0], medal_name, result });
        const sorted = sortMedalList([m('Gold', 91), m('Silver', 80), m('Gold', 98.5), m('Silver', 88), m('Gold', 95)]);
        expect(sorted.map(x => `${x.medal_name}:${x.result}`)).toEqual(['Gold:98.5', 'Gold:95', 'Gold:91', 'Silver:88', 'Silver:80']);
    });
});

describe('workbook formatting', () => {
    const wb = buildFinalReportWorkbook(reportFixture);
    const cells = (name: string) => Object.entries(wb.Sheets[name]).filter(([k]) => !k.startsWith('!')).map(([, c]) => c as { v: unknown; z?: string; s?: { font?: { bold?: boolean } } });

    it('makes header rows bold', () => {
        expect((wb.Sheets.Bookings.A1 as { s?: { font?: { bold?: boolean } } }).s?.font?.bold).toBe(true);
        expect((wb.Sheets.Medals.A1 as { s?: { font?: { bold?: boolean } } }).s?.font?.bold).toBe(true);
    });

    it('stores summary amounts as numbers with a thousand separator format', () => {
        const due = cells('Summary').find(c => c.v === 1500);
        expect(due?.z).toBe('#,##0.00');
    });

    it('adds a filter to the Bookings and Medals sheets', () => {
        expect(wb.Sheets.Bookings['!autofilter']).toBeTruthy();
        expect(wb.Sheets.Medals['!autofilter']).toBeTruthy();
    });
});

describe('medal sections', () => {
    it('shows a total row and a course by medal grid', () => {
        const rows = summaryRows(reportFixture);
        expect(rows).toContainEqual(['Total', 2, 1, 1]);
        expect(rows).toContainEqual(['Course', 'Gold Medal', 'Total']);
        expect(rows).toContainEqual(['Certificate Course in Pharmacy Practice', 2, 2]);
    });
});

describe('sortMedalList by course and batch', () => {
    it('groups by medal, then course, then batch, highest result first', () => {
        const m = (medal_name: string, parent_course_name: string, course_code: string, result: number) =>
            ({ ...reportFixture.medal_list[0], medal_name, parent_course_name, course_code, result });
        const sorted = sortMedalList([
            m('Gold', 'B Course', 'B1', 99), m('Gold', 'A Course', 'A2', 97), m('Gold', 'A Course', 'A1', 91),
            m('Gold', 'A Course', 'A1', 96), m('Silver', 'A Course', 'A1', 80),
        ]);
        expect(sorted.map(x => `${x.medal_name}:${x.course_code}:${x.result}`))
            .toEqual(['Gold:A1:96', 'Gold:A1:91', 'Gold:A2:97', 'Gold:B1:99', 'Silver:A1:80']);
    });
});

describe('medals by batch', () => {
    it('counts medals per course batch', () => {
        const rows = summaryRows(reportFixture);
        expect(rows).toContainEqual(['Course', 'Batch', 'Gold Medal', 'Total']);
        expect(rows).toContainEqual(['Certificate Course in Pharmacy Practice', 'CPCC31 - Batch 21', 1, 1]);
    });
});

describe('summary course order', () => {
    it('lists Advanced Course, then Certificate Course, then the rest by name', () => {
        const names = ['Workshop in Pharmacy Practice', 'Certificate Course in Pharmacy Practice', 'Basic to Brilliance English Course', 'Advanced Course in Pharmacy Practice'];
        const expected = ['Advanced Course in Pharmacy Practice', 'Certificate Course in Pharmacy Practice', 'Basic to Brilliance English Course', 'Workshop in Pharmacy Practice'];
        const r = {
            ...reportFixture,
            medals: { ...reportFixture.medals, by_course: names.map(n => ({ parent_course_name: n, medal_name: 'Gold Medal', count: 1 })) },
            courses: names.map((n, i) => ({ parent_course_id: i, course_name: n, bookings: 1 })),
            medal_list: names.map((n, i) => ({ ...reportFixture.medal_list[0], parent_course_name: n, course_code: `X${i}` })),
        };
        const rows = summaryRows(r);
        const after = (title: string) => {
            const i = rows.findIndex(x => x.length === 1 && x[0] === title);
            return rows.slice(i + 2, i + 2 + names.length).map(x => x[0]);
        };
        expect(after('Medals by course')).toEqual(expected);
        expect(after('Medals by batch')).toEqual(expected);
        expect(after('Courses')).toEqual(expected);
    });
});

describe('summary sheet title', () => {
    it('starts with the PDF title and convocation name', () => {
        const ws = buildFinalReportWorkbook(reportFixture).Sheets.Summary;
        expect(ws.A1.v).toBe('Convocation Final Report');
        expect(ws.A2.v).toBe(reportFixture.overview.convocation_name);
        expect(ws.A4.v).toBe('Overview');
    });
});

describe('item labels', () => {
    it('names photo_package Graduation Hats, as the package form does', () => {
        const rows = summaryRows(reportFixture);
        expect(rows.some(r => r[0] === 'Graduation Hats')).toBe(true);
        expect(rows.some(r => r[0] === 'Photo packages')).toBe(false);
    });
});
