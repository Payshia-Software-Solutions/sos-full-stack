import { describe, it, expect } from 'vitest';
import { gradeFor, gradeCell, forSession, studentListByCourse, LATE_LIST, buildStudentListPdf, buildStudentListWorkbook } from './final-student-list';
import { reportFixture, emptyReportFixture } from './final-report.fixture';
import type { StudentListRow } from '../actions/convocation-report';

const row = (reference_number: string, result: number, medals: string[] = [], course_code = 'CPCC31', parent_course_name = 'Course A'): StudentListRow => ({
    reference_number, student_number: `PA${reference_number}`, name_on_certificate: 'N', session: 1,
    parent_course_name, course_code, batch_name: 'Batch', result, medals,
});

describe('gradeFor', () => {
    it('uses the certificate grading scale', () => {
        expect(gradeFor(100)).toBe('A+');
        expect(gradeFor(90)).toBe('A+');
        expect(gradeFor(89.99)).toBe('A');
        expect(gradeFor(75)).toBe('A-');
        expect(gradeFor(70)).toBe('B+');
        expect(gradeFor(65)).toBe('B');
        expect(gradeFor(60)).toBe('B-');
        expect(gradeFor(55)).toBe('C+');
        expect(gradeFor(45)).toBe('C');
        expect(gradeFor(40)).toBe('C-');
        expect(gradeFor(35)).toBe('D+');
        expect(gradeFor(30)).toBe('D');
        expect(gradeFor(29.9)).toBe('E');
    });
});

describe('studentListByCourse', () => {
    it('puts merit in the Merits list by result, then each grade by booking id', () => {
        const [merits, batch] = studentListByCourse([
            row('120', 99), row('105', 90.5), row('300', 82), row('110', 85),
            row('500', 70, ['Merit Medal']), row('400', 95, ['Gold Medal', 'Merit Medal']),
        ]);
        expect(merits.rows.map(r => r.reference_number)).toEqual(['400', '500']);
        expect(batch.rows.map(r => r.reference_number)).toEqual(['105', '120', '110', '300']);
    });

    it('sorts booking ids as numbers', () => {
        const [batch] = studentListByCourse([row('1000', 95), row('999', 92)]);
        expect(batch.rows.map(r => r.reference_number)).toEqual(['999', '1000']);
    });

    it('makes one list per course, all its batches together', () => {
        const lists = studentListByCourse([
            row('3', 90, [], 'B10', 'Course B'), row('2', 91, [], 'A10', 'Course A'), row('1', 95, [], 'A2', 'Course A'),
        ]);
        expect(lists.map(l => l.parent_course_name)).toEqual(['Course A', 'Course B']);
        expect(lists[0].rows.map(r => r.reference_number)).toEqual(['1', '2']);
    });
});

describe('student list files', () => {
    it('builds the PDF and the workbook', () => {
        expect(buildStudentListPdf(reportFixture).getNumberOfPages()).toBeGreaterThanOrEqual(1);
        expect(buildStudentListWorkbook(reportFixture).SheetNames).toEqual(['Certificate Course in Pharmacy']);
    });

    it('builds for a convocation with no bookings', () => {
        expect(() => buildStudentListPdf(emptyReportFixture)).not.toThrow();
        expect(buildStudentListWorkbook(emptyReportFixture).SheetNames).toEqual(['No students']);
    });
});

describe('workshop batches', () => {
    it('have no grade and list by booking id', () => {
        const [batch] = studentListByCourse([
            row('300', 0, ['Participation Medal'], 'CPCC30', 'Workshop in Pharmacy Practice'),
            row('120', 0, ['Participation Medal'], 'CPCC30', 'Workshop in Pharmacy Practice'),
        ]);
        expect(batch.rows.map(r => r.reference_number)).toEqual(['120', '300']);
        expect(batch.graded).toBe(false);
        expect(gradeCell(batch, batch.rows[0])).toBe('-');
    });

    it('non workshop batches are graded', () => {
        const [batch] = studentListByCourse([row('1', 92)]);
        expect(batch.graded).toBe(true);
        expect(gradeCell(batch, batch.rows[0])).toBe('A+');
    });
});

describe('course order', () => {
    it('lists Advanced Course first, then Certificate Course, then the rest by name', () => {
        const batches = studentListByCourse([
            row('1', 90, [], 'W1', 'Workshop in Pharmacy Practice'),
            row('2', 90, [], 'E1', 'Basic to Brilliance English Course'),
            row('3', 90, [], 'C1', 'Certificate Course in Pharmacy Practice'),
            row('4', 90, [], 'P1', 'Certificate Course in Pharmaceuticals'),
            row('5', 90, [], 'A1', 'Advanced Course in Pharmacy Practice'),
        ]);
        expect(batches.map(b => b.rows[0].course_code)).toEqual(['A1', 'C1', 'E1', 'P1', 'W1']);
    });
});

describe('session lists', () => {
    it('keeps only the chosen session', () => {
        const s = (ref: string, session: number) => ({ ...row(ref, 90), session });
        expect(forSession([s('1', 1), s('2', 2), s('3', 1)], 1).map(r => r.reference_number)).toEqual(['1', '3']);
        expect(forSession([s('1', 1), { ...row('4', 90), session: '2' }], 2).map(r => r.reference_number)).toEqual(['4']);
    });

    it('builds a file for one session', () => {
        expect(buildStudentListWorkbook(reportFixture, 2).SheetNames).toEqual(['Certificate Course in Pharmacy']);
        expect(buildStudentListWorkbook(reportFixture, 1).SheetNames).toEqual(['No students']);
        expect(() => buildStudentListPdf(reportFixture, 2)).not.toThrow();
    });
});

describe('Advanced + Certificate list', () => {
    const ADV = 'Advanced Course in Pharmacy Practice';
    const CERT = 'Certificate Course in Pharmacy Practice';

    it('puts students with both courses in one combined list, once, before the others', () => {
        const lists = studentListByCourse([
            row('10', 95, [], 'ACPP1', ADV), row('10', 70, [], 'CPCC1', CERT),
            row('11', 85, [], 'ACPP1', ADV),
            row('12', 80, [], 'CPCC1', CERT),
        ]);
        expect(lists.map(l => l.parent_course_name)).toEqual(['Advanced + Certificate', ADV, CERT]);
        expect(lists[0].rows.map(r => r.reference_number)).toEqual(['10']);
        expect(lists[0].rows[0].certificate?.course_code).toBe('CPCC1');
        expect(lists[1].rows.map(r => r.reference_number)).toEqual(['11']);
        expect(lists[2].rows.map(r => r.reference_number)).toEqual(['12']);
    });

    it('orders the combined list by the Advanced result', () => {
        const [combined] = studentListByCourse([
            row('20', 70, [], 'ACPP1', ADV), row('20', 99, [], 'CPCC1', CERT),
            row('21', 92, [], 'ACPP1', ADV), row('21', 50, [], 'CPCC1', CERT),
        ]);
        expect(combined.rows.map(r => r.reference_number)).toEqual(['21', '20']);
    });

    it('counts a merit medal from either course', () => {
        const [merits, combined] = studentListByCourse([
            row('30', 91, [], 'ACPP1', ADV), row('30', 60, [], 'CPCC1', CERT),
            row('31', 60, [], 'ACPP1', ADV), row('31', 60, ['Merit Medal'], 'CPCC1', CERT),
        ]);
        expect(merits.rows.map(r => r.reference_number)).toEqual(['31']);
        expect(combined.rows.map(r => r.reference_number)).toEqual(['30']);
    });
});

describe('PDF page orientation', () => {
    it('prints every list landscape, including long lists that run onto more pages', () => {
        const r = {
            ...reportFixture,
            student_list: [
                row('1', 90, [], 'ACPP1', 'Advanced Course in Pharmacy Practice'),
                row('1', 80, [], 'CPCC1', 'Certificate Course in Pharmacy Practice'),
                ...Array.from({ length: 80 }, (_, i) => row(String(100 + i), 85, [], 'E1', 'Basic to Brilliance English Course')),
            ],
        };
        const doc = buildStudentListPdf(r);
        expect(doc.getNumberOfPages()).toBeGreaterThan(2);
        for (let i = 1; i <= doc.getNumberOfPages(); i++) {
            doc.setPage(i);
            expect(doc.internal.pageSize.getWidth()).toBeGreaterThan(doc.internal.pageSize.getHeight());
        }
    });
});

describe('merit medal names', () => {
    it('counts any medal with "merit" in its name', () => {
        const [merits, list] = studentListByCourse([row('1', 99), row('2', 60, ['Special Merit Medal', 'Gold Medal'])]);
        expect(merits.rows.map(r => r.reference_number)).toEqual(['2']);
        expect(list.rows.map(r => r.reference_number)).toEqual(['1']);
    });
});

describe('Merits list', () => {
    const ADV = 'Advanced Course in Pharmacy Practice';
    const CERT = 'Certificate Course in Pharmacy Practice';

    it('comes first with merit students of every course, highest result first, and they leave their course lists', () => {
        const lists = studentListByCourse([
            row('1', 70, ['Special Merit Medal'], 'E1', 'Basic to Brilliance English Course'),
            row('2', 95, ['Merit Medal'], 'C1', CERT),
            row('3', 99, [], 'C1', CERT),
            row('4', 80, [], 'A1', ADV), row('4', 60, ['Merit Medal'], 'C1', CERT),
        ]);
        expect(lists.map(l => l.parent_course_name)).toEqual(['Merits', CERT]);
        expect(lists[0].rows.map(r => r.reference_number)).toEqual(['2', '4', '1']);
        expect(lists[0].rows.map(r => r.list)).toEqual([CERT, 'Advanced + Certificate', 'Basic to Brilliance English Course']);
        expect(lists[1].rows.map(r => r.reference_number)).toEqual(['3']);
    });
});

describe('student list Excel matches the PDF', () => {
    const r = { ...reportFixture, student_list: [row('1', 92.5, ['Special Merit Medal']), row('2', 80)] };
    const wb = buildStudentListWorkbook(r, 1);

    it('has one sheet per list, Merits first', () => {
        expect(wb.SheetNames).toEqual(['Merits', 'Course A']);
    });

    it('has the PDF title rows and a bold header', () => {
        const ws = wb.Sheets['Course A'];
        expect(ws.A1.v).toBe('Final Student List | Session 1');
        expect(ws.A2.v).toBe(reportFixture.overview.convocation_name);
        expect(ws.A3.v).toBe('Course A (1)');
        expect(ws.A4.v).toBe('#');
        expect((ws.A4 as { s?: { font?: { bold?: boolean } } }).s?.font?.bold).toBe(true);
    });

    it('stores merit results as numbers', () => {
        const ws = wb.Sheets.Merits;
        expect(ws.G5.v).toBe(92.5);
        expect(ws.G5.z).toBe('0.00');
    });
});

describe('cutoff date', () => {
    const at = (r: StudentListRow, registered_at: string) => ({ ...r, registered_at });
    const CUTOFF = '2026-12-05 23:59:59';

    it('sorts bookings up to the cutoff and lists later ones last, in booking order', () => {
        const lists = studentListByCourse([
            at(row('1', 80), '2026-12-01 09:00:00'),
            at(row('2', 99), '2026-12-07 10:00:00'),
            at(row('3', 95, ['Merit Medal']), '2026-12-06 08:00:00'),
            at(row('4', 92), '2026-12-05 23:59:59'),
        ], CUTOFF);
        expect(lists.map(l => l.parent_course_name)).toEqual(['Course A', LATE_LIST]);
        expect(lists[0].rows.map(r => r.reference_number)).toEqual(['4', '1']);
        expect(lists[1].rows.map(r => r.reference_number)).toEqual(['3', '2']);
        expect(lists[1].late).toBe(true);
    });

    it('lists a late booking once even with two courses', () => {
        const lists = studentListByCourse([
            at(row('7', 90, [], 'A1', 'Advanced Course in Pharmacy Practice'), '2026-12-09 10:00:00'),
            at(row('7', 80, [], 'C1', 'Certificate Course in Pharmacy Practice'), '2026-12-09 10:00:00'),
        ], CUTOFF);
        expect(lists).toHaveLength(1);
        expect(lists[0].rows.map(r => r.reference_number)).toEqual(['7']);
        expect(lists[0].rows[0].certificate?.course_code).toBe('C1');
        expect(lists[0].late).toBe(true);
    });

    it('changes nothing without a cutoff', () => {
        const lists = studentListByCourse([at(row('2', 99), '2026-12-07 10:00:00'), at(row('1', 80), '2026-12-01 09:00:00')]);
        expect(lists.map(l => l.parent_course_name)).toEqual(['Course A']);
    });
});

describe('studentListByCourse: one row per booking', () => {
    const lists = (l: ReturnType<typeof studentListByCourse>) => l.map(b => [b.parent_course_name, b.rows.map(r => r.reference_number)]);

    it('lists a booking with several courses only in its first list', () => {
        expect(lists(studentListByCourse([
            row('1', 80, [], 'CPCC35', 'Advanced Course in Pharmacy Practice'),
            row('1', 0, [], 'WS1', 'Workshop in Pharmacy Practice'),
            row('2', 0, [], 'WS1', 'Workshop in Pharmacy Practice'),
        ]))).toEqual([['Advanced Course in Pharmacy Practice', ['1']], ['Workshop in Pharmacy Practice', ['2']]]);
    });

    it('lists a booking with two batches of one course once', () => {
        expect(lists(studentListByCourse([
            row('1', 0, [], 'WS1', 'Workshop in Pharmacy Practice'),
            row('1', 0, [], 'WS2', 'Workshop in Pharmacy Practice'),
        ]))).toEqual([['Workshop in Pharmacy Practice', ['1']]]);
    });

    it('lists a merit booking only under Merits, even with merits in two courses', () => {
        expect(lists(studentListByCourse([
            row('1', 95, ['Merit Medal'], 'A1', 'Course A'),
            row('1', 90, ['Merit Medal'], 'B1', 'Course B'),
            row('1', 0, [], 'WS1', 'Workshop in Pharmacy Practice'),
        ]))).toEqual([['Merits', ['1']]]);
    });
});
