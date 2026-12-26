import { describe, it, expect } from 'vitest';
import { assignCeremonyNumbers, buildCeremonyRows, ceremonyNumberErrors, ceremonySuffix, keepCurrentNumbers } from './ceremony-numbers';
import { reportFixture } from './final-report.fixture';
import type { ConvocationFinalReport, StudentListRow } from '../actions/convocation-report';

const ADV = 'Advanced Course in Pharmacy Practice';
const CERT = 'Certificate Course in Pharmacy Practice';

const row = (reference_number: string, session: number, result: number, parent_course_name = CERT, medals: string[] = []): StudentListRow => ({
    reference_number, student_number: `PA${reference_number}`, name_on_certificate: 'N', session,
    parent_course_name, course_code: 'C1', batch_name: 'B', result, medals,
});
const booking = (reference_number: string, session: number, active = true, ceremony_number: string | null = null) =>
    ({ ...reportFixture.bookings_detail[0], reference_number, session, active, ceremony_number });

const report = (student_list: StudentListRow[], bookings: ReturnType<typeof booking>[]): ConvocationFinalReport =>
    ({ ...reportFixture, student_list, bookings_detail: bookings });

const asMap = (r: ConvocationFinalReport) => Object.fromEntries(assignCeremonyNumbers(r).map(n => [n.reference_number, n.ceremony_number]));

describe('ceremonySuffix', () => {
    it('is M, E, then S<n>', () => {
        expect([ceremonySuffix(1), ceremonySuffix(2), ceremonySuffix(3)]).toEqual(['M', 'E', 'S3']);
    });
});

describe('assignCeremonyNumbers', () => {
    it('follows the student list order per session, M for session 1 and E for session 2', () => {
        const r = report(
            [row('10', 1, 80), row('11', 1, 95), row('20', 2, 70)],
            [booking('10', 1), booking('11', 1), booking('20', 2)],
        );
        expect(asMap(r)).toEqual({ '11': '1M', '10': '2M', '20': '1E' });
    });

    it('numbers a booking once, from the first list it appears in', () => {
        const r = report(
            [row('10', 1, 60, CERT, ['Merit Medal']), row('10', 1, 99, 'Basic to Brilliance English Course'), row('11', 1, 99)],
            [booking('10', 1), booking('11', 1)],
        );
        const numbers = assignCeremonyNumbers(r);
        expect(numbers.filter(n => n.reference_number === '10')).toHaveLength(1);
        expect(asMap(r)).toEqual({ '10': '1M', '11': '2M' });
    });

    it('numbers the Advanced + Certificate booking once', () => {
        const r = report([row('5', 1, 90, ADV), row('5', 1, 80, CERT)], [booking('5', 1)]);
        expect(assignCeremonyNumbers(r)).toEqual([{ reference_number: '5', ceremony_number: '1M', session: 1 }]);
    });

    it('numbers active bookings missing from the list after the listed ones, by booking id', () => {
        const r = report([row('50', 1, 90)], [booking('50', 1), booking('9', 1), booking('3', 1)]);
        expect(asMap(r)).toEqual({ '50': '1M', '3': '2M', '9': '3M' });
    });

    it('skips inactive bookings', () => {
        const r = report([row('1', 1, 90)], [booking('1', 1), booking('2', 1, false)]);
        expect(asMap(r)).toEqual({ '1': '1M' });
    });
});

describe('buildCeremonyRows', () => {
    it('gives each booking its list, grade, current and suggested number', () => {
        const r = report(
            [row('10', 1, 92, CERT, ['Merit Medal']), row('11', 1, 81), row('12', 1, 0, 'Workshop in Pharmacy Practice')],
            [booking('10', 1, true, '7M'), booking('11', 1), booking('12', 1), booking('13', 1)],
        );
        expect(buildCeremonyRows(r).map(x => [x.reference_number, x.list, x.grade, x.current, x.suggested])).toEqual([
            ['10', 'Merits', 'A+', '7M', '1M'],
            ['11', CERT, 'A', '', '2M'],
            ['12', 'Workshop in Pharmacy Practice', '-', '', '3M'],
            ['13', 'Booked, but no matching batch enrollment', '', '', '4M'],
        ]);
    });
});

describe('ceremonyNumberErrors', () => {
    it('flags empty, bad format, wrong session letter and duplicates', () => {
        const errors = ceremonyNumberErrors([
            { reference_number: '1', session: 1, value: '1M' },
            { reference_number: '2', session: 1, value: '' },
            { reference_number: '3', session: 1, value: 'M3' },
            { reference_number: '4', session: 2, value: '4M' },
            { reference_number: '5', session: 1, value: '1m' },
        ]);
        expect(Object.keys(errors).sort()).toEqual(['1', '2', '3', '4', '5']);
        expect(errors['1']).toMatch(/twice/);
    });

    it('accepts a clean set', () => {
        expect(ceremonyNumberErrors([
            { reference_number: '1', session: 1, value: '1M' },
            { reference_number: '2', session: 2, value: ' 1e ' },
        ])).toEqual({});
    });
});

describe('keepCurrentNumbers', () => {
    const r = (reference_number: string, session: number, current: string) => ({ reference_number, session, current });

    it('keeps valid current numbers and gives late bookings the next free number of their session', () => {
        expect(keepCurrentNumbers([
            r('1', 1, '1M'), r('2', 1, '2M'), r('9', 1, ''), r('3', 2, '1E'), r('10', 2, ''), r('11', 1, ''),
        ])).toEqual({ '1': '1M', '2': '2M', '9': '3M', '3': '1E', '10': '2E', '11': '4M' });
    });

    it('renumbers a current number that is invalid or used twice', () => {
        expect(keepCurrentNumbers([r('1', 1, '5M'), r('2', 1, '5M'), r('3', 1, '7E')]))
            .toEqual({ '1': '5M', '2': '6M', '3': '7M' });
    });
});
