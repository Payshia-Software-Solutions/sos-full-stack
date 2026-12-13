import { describe, it, expect } from 'vitest';
import { podiumRows, podiumSections, buildPodiumListPdf, PODIUM_HEAD } from './podium-list';
import { studentListByCourse } from './final-student-list';
import { reportFixture, emptyReportFixture } from './final-report.fixture';
import type { StudentListRow } from '../actions/convocation-report';

const row = (reference_number: string, result: number, extra: Partial<StudentListRow> = {}): StudentListRow => ({
    reference_number, student_number: `PA${reference_number}`, name_on_certificate: 'Full Name', session: 1,
    parent_course_name: 'Course A', course_code: 'CPCC31', batch_name: 'Batch', result, medals: [], ...extra,
});

describe('podiumRows', () => {
    it('has the podium columns', () => {
        expect(PODIUM_HEAD).toEqual(['#', 'Ceremony No', 'Student No', 'Name with Initials', 'Course', 'Medal']);
    });

    it('shows ceremony number, name with initials, course and medal', () => {
        const [b] = studentListByCourse([row('1', 95, { ceremony_number: '3M', name_with_initials: 'A. B. Perera', medals: ['Gold Medal'] })]);
        expect(podiumRows(b)).toEqual([[1, '3M', 'PA1', 'A. B. Perera', 'Course A', 'Gold Medal']]);
    });

    it('shows - without a ceremony number and falls back to the name on certificate', () => {
        const [b] = studentListByCourse([row('1', 95, { ceremony_number: null, name_with_initials: '  ' })]);
        expect(podiumRows(b)[0].slice(1, 4)).toEqual(['-', 'PA1', 'Full Name']);
    });

    it('shows both batches for an Advanced + Certificate booking', () => {
        const [b] = studentListByCourse([
            row('1', 80, { parent_course_name: 'Advanced Course in Pharmacy Practice', course_code: 'CPCC35', medals: ['Gold Medal'] }),
            row('1', 70, { parent_course_name: 'Certificate Course in Pharmacy Practice', course_code: 'CPCC31' }),
        ]);
        const [cells] = podiumRows(b);
        expect(cells[4]).toBe('Advanced Course in Pharmacy Practice + Certificate Course in Pharmacy Practice');
        expect(String(cells[5])).toContain('Adv: Gold Medal');
    });

    it('keeps the student list order', () => {
        const list = [row('3', 50), row('1', 95), row('2', 70, { medals: ['Merit Medal'] })];
        const names = studentListByCourse(list).flatMap(b => b.rows.map(r => r.reference_number));
        const podium = studentListByCourse(list).flatMap(b => podiumRows(b).map((_, i) => b.rows[i].reference_number));
        expect(podium).toEqual(names);
    });
});

describe('podiumSections', () => {
    it('lists a Merits student only once, under Merits', () => {
        const sections = podiumSections([row('1', 95, { medals: ['Merit Medal'] }), row('2', 80)]);
        expect(sections.map(b => [b.parent_course_name, b.rows.map(r => r.reference_number)]))
            .toEqual([['Merits', ['1']], ['Course A', ['2']]]);
    });

    it('drops a course list left with only Merits students', () => {
        const sections = podiumSections([row('1', 95, { medals: ['Merit Medal'] })]);
        expect(sections.map(b => b.parent_course_name)).toEqual(['Merits']);
    });
});

describe('buildPodiumListPdf', () => {
    it('builds for an empty session and for the fixture', () => {
        expect(buildPodiumListPdf(emptyReportFixture, 1).getNumberOfPages()).toBe(1);
        expect(() => buildPodiumListPdf(reportFixture, 1)).not.toThrow();
    });
});
