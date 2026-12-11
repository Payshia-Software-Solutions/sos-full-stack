import type { ConvocationFinalReport } from '../actions/convocation-report';
import { forSession, studentListByCourse } from './final-student-list';

export interface CeremonyNumber {
    reference_number: string;
    ceremony_number: string;
    session: number;
}

/** Ceremony number suffix of a session: 1 → M (morning), 2 → E (evening), n → S<n>. Same rule as the server. */
export const ceremonySuffix = (session: number) => (session === 1 ? 'M' : session === 2 ? 'E' : `S${session}`);

/**
 * Ceremony numbers for every active booking, per session, in the final student list order
 * (the same order as the student list PDF). A booking gets one number, from the first list it
 * appears in. Active bookings missing from the list (no matching enrollment) come after, by booking id.
 */
export const assignCeremonyNumbers = (r: ConvocationFinalReport): CeremonyNumber[] => {
    const active = r.bookings_detail.filter(b => b.active);
    const sessions = Array.from(new Set(active.map(b => Number(b.session)))).sort((a, b) => a - b);
    const out: CeremonyNumber[] = [];

    for (const session of sessions) {
        const activeRefs = new Set(active.filter(b => Number(b.session) === session).map(b => String(b.reference_number)));
        const ordered: string[] = [];
        const seen = new Set<string>();
        const add = (ref: string) => {
            if (!seen.has(ref) && activeRefs.has(ref)) { seen.add(ref); ordered.push(ref); }
        };
        for (const list of studentListByCourse(forSession(r.student_list ?? [], session))) {
            list.rows.forEach(row => add(String(row.reference_number)));
        }
        [...activeRefs]
            .filter(ref => !seen.has(ref))
            .sort((a, b) => (Number(a) || 0) - (Number(b) || 0) || a.localeCompare(b))
            .forEach(add);
        ordered.forEach((ref, i) => out.push({ reference_number: ref, ceremony_number: `${i + 1}${ceremonySuffix(session)}`, session }));
    }
    return out;
};
