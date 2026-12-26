import type { ConvocationCourseMedal } from '../types';

/** The fields of a student's booking these helpers read. */
export interface StudentPassBooking {
    list_finalized?: boolean;
    ceremony_number?: string | null;
    registration_status?: string | null;
    medal_name?: string | null;
    course_medals?: ConvocationCourseMedal[];
}

const realNumber = (n?: string | null) => {
    const v = (n ?? '').trim();
    return v && v !== '0' && v.toLowerCase() !== 'not assigned' ? v : null;
};

/**
 * Ceremony number a student may see: none until the convocation list is finalized. Once finalized,
 * the booking's own number (set by Finalize), else the number imported in convocation_student_info.
 */
export const studentCeremonyNumber = (booking: StudentPassBooking, importedNumber?: string | null): string | null =>
    booking.list_finalized ? realNumber(booking.ceremony_number) ?? realNumber(importedNumber) : null;

/**
 * Booking status a student sees. Until the list is finalized every active booking shows "registered"
 * (neither "pending" nor "confirmed"); rejected and canceled bookings keep their status.
 */
export const studentStatus = (booking: StudentPassBooking): string => {
    const s = (booking.registration_status ?? '').trim().toLowerCase();
    if (!booking.list_finalized && s !== 'rejected' && s !== 'canceled') return 'registered';
    return s;
};

/** Medals grouped by batch, from course_medals; falls back to the medal_name list (no batch). */
export const medalsByBatch = (booking: StudentPassBooking): { course_code: string; names: string[] }[] => {
    const groups = new Map<string, string[]>();
    for (const m of booking.course_medals ?? []) {
        const name = (m.name ?? '').trim();
        if (!name) continue;
        const names = groups.get(m.course_code) ?? [];
        if (!names.includes(name)) names.push(name);
        groups.set(m.course_code, names);
    }
    if (groups.size > 0) return [...groups.entries()].map(([course_code, names]) => ({ course_code, names }));
    const names = (booking.medal_name ?? '').split(',').map(n => n.trim()).filter(Boolean);
    return names.length ? [{ course_code: '', names }] : [];
};

/** Medals a student may see: none until the convocation list is finalized. */
export const studentMedals = (booking: StudentPassBooking) => (booking.list_finalized ? medalsByBatch(booking) : []);

/** The admission PDF is available to the student only once the convocation list is finalized. */
export const canDownloadPass = (booking: StudentPassBooking): boolean => !!booking.list_finalized;

/** True once the ceremony day (held_on) has passed; no or bad date means not over. */
export const ceremonyOver = (heldOn: string | null | undefined, now: Date = new Date()): boolean => {
    const day = (heldOn ?? '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return day < today;
};
