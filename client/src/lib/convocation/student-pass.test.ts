import { describe, it, expect } from 'vitest';
import { studentCeremonyNumber, studentStatus, medalsByBatch, studentMedals, canDownloadPass, ceremonyOver } from './student-pass';

describe('studentCeremonyNumber', () => {
    it('hides every number until the list is finalized', () => {
        expect(studentCeremonyNumber({ list_finalized: false, ceremony_number: '12M' }, '40M')).toBeNull();
        expect(studentCeremonyNumber({ ceremony_number: '12M' }, null)).toBeNull();
    });

    it('shows the booking number once finalized, ignoring placeholders', () => {
        expect(studentCeremonyNumber({ list_finalized: true, ceremony_number: '12M' }, null)).toBe('12M');
        expect(studentCeremonyNumber({ list_finalized: true, ceremony_number: '0' }, null)).toBeNull();
        expect(studentCeremonyNumber({ list_finalized: true, ceremony_number: 'Not Assigned' }, null)).toBeNull();
    });

    it('prefers the finalized booking number over an old imported one', () => {
        expect(studentCeremonyNumber({ list_finalized: true, ceremony_number: '12M' }, '40M')).toBe('12M');
        expect(studentCeremonyNumber({ list_finalized: true, ceremony_number: null }, '40M')).toBe('40M');
    });
});

describe('studentStatus', () => {
    it('shows every active booking as registered before the list is finalized', () => {
        expect(studentStatus({ list_finalized: false, registration_status: 'confirmed' })).toBe('registered');
        expect(studentStatus({ list_finalized: false, registration_status: 'paid' })).toBe('registered');
        expect(studentStatus({ list_finalized: false, registration_status: 'pending' })).toBe('registered');
        expect(studentStatus({ registration_status: 'Pending' })).toBe('registered');
        expect(studentStatus({ list_finalized: true, registration_status: 'confirmed' })).toBe('confirmed');
        expect(studentStatus({ list_finalized: false, registration_status: 'canceled' })).toBe('canceled');
    });
});

describe('medalsByBatch', () => {
    it('groups course medals by batch (booking 2305: Special Merit and Gold)', () => {
        expect(medalsByBatch({
            medal_name: 'Special Merit Medal',
            course_medals: [
                { course_id: '1', course_code: 'CPCC35', medal_type_id: 4, name: 'Special Merit Medal', source: 'manual' },
                { course_id: '1', course_code: 'CPCC35', medal_type_id: 1, name: 'Gold Medal', source: 'auto' },
            ],
        })).toEqual([{ course_code: 'CPCC35', names: ['Special Merit Medal', 'Gold Medal'] }]);
    });

    it('falls back to medal_name when there are no batch medals', () => {
        expect(medalsByBatch({ medal_name: 'Gold Medal, Merit Medal', course_medals: [] }))
            .toEqual([{ course_code: '', names: ['Gold Medal', 'Merit Medal'] }]);
        expect(medalsByBatch({ medal_name: null })).toEqual([]);
    });

    it('skips unnamed medals and repeats', () => {
        expect(medalsByBatch({
            course_medals: [
                { course_id: '1', course_code: 'A1', medal_type_id: 1, name: 'Gold Medal' },
                { course_id: '1', course_code: 'A1', medal_type_id: 1, name: 'Gold Medal' },
                { course_id: '2', course_code: 'B1', medal_type_id: 0, name: null },
            ],
        })).toEqual([{ course_code: 'A1', names: ['Gold Medal'] }]);
    });
});

describe('before the list is finalized', () => {
    const medals = [{ course_code: 'CPCC35', name: 'Gold Medal' }] as never;

    it('hides medals until finalized', () => {
        expect(studentMedals({ list_finalized: false, course_medals: medals, medal_name: 'Gold Medal' })).toEqual([]);
        expect(studentMedals({ course_medals: medals })).toEqual([]);
        expect(studentMedals({ list_finalized: true, course_medals: medals })).toEqual([{ course_code: 'CPCC35', names: ['Gold Medal'] }]);
    });

    it('allows the admission PDF only once finalized', () => {
        expect(canDownloadPass({ list_finalized: false })).toBe(false);
        expect(canDownloadPass({})).toBe(false);
        expect(canDownloadPass({ list_finalized: true })).toBe(true);
    });
});

describe('ceremonyOver', () => {
    const now = new Date('2026-12-13T19:00:00');
    it('is over only after the ceremony day', () => {
        expect(ceremonyOver('2027-01-10 00:00:00', now)).toBe(false);
        expect(ceremonyOver('2026-12-13 00:00:00', now)).toBe(false);
        expect(ceremonyOver('2026-12-12 00:00:00', now)).toBe(true);
    });
    it('is not over without a date', () => {
        expect(ceremonyOver(null, now)).toBe(false);
        expect(ceremonyOver('', now)).toBe(false);
        expect(ceremonyOver('not a date', now)).toBe(false);
    });
});
