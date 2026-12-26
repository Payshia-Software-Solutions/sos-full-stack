import type { ConvocationFinalReport } from '../actions/convocation-report';
import { forSession, gradeFor, studentListByCourse } from './final-student-list';

export interface CeremonyNumber {
    reference_number: string;
    ceremony_number: string;
    session: number;
}

/** One booking on the ceremony numbers screen, in final student list order. */
export interface CeremonyRow {
    session: number;
    /** List it is numbered from: Merits, Advanced + Certificate, a course, or NOT_IN_LIST. */
    list: string;
    reference_number: string;
    student_number: string;
    name: string;
    batch: string;
    /** Each batch of the booking with its own result and grade (Advanced first, then Certificate). */
    batches: { code: string; result: number | null; grade: string }[];
    result: number | null;
    grade: string;
    payment_status: string;
    /** Number stored on the booking now ('' when none). */
    current: string;
    /** Number from the list order. */
    suggested: string;
}

export const NOT_IN_LIST = 'Booked, but no matching batch enrollment';

/** Ceremony number suffix of a session: 1 → M (morning), 2 → E (evening), n → S<n>. Same rule as the server. */
export const ceremonySuffix = (session: number) => (session === 1 ? 'M' : session === 2 ? 'E' : `S${session}`);

/**
 * Every active booking, per session, in the final student list order (the same order as the student
 * list PDF), with its suggested number. A booking appears once, from the first list it is in.
 * Active bookings missing from the list (no matching enrollment) come after, by booking id.
 */
export const buildCeremonyRows = (r: ConvocationFinalReport): CeremonyRow[] => {
    const active = r.bookings_detail.filter(b => b.active);
    const bookingByRef = new Map(active.map(b => [String(b.reference_number), b]));
    const sessions = Array.from(new Set(active.map(b => Number(b.session)))).sort((a, b) => a - b);
    const rows: CeremonyRow[] = [];

    for (const session of sessions) {
        const seen = new Set<string>();
        const sessionRows: Omit<CeremonyRow, 'suggested'>[] = [];
        const add = (ref: string, list: string, extra: Partial<CeremonyRow>) => {
            const b = bookingByRef.get(ref);
            if (!b || Number(b.session) !== session || seen.has(ref)) return;
            seen.add(ref);
            sessionRows.push({
                session, list, reference_number: ref, student_number: b.student_number,
                name: b.name_on_certificate ?? '', batch: '', batches: [], result: null, grade: '',
                payment_status: b.payment_status, current: (b.ceremony_number ?? '').trim(), ...extra,
            });
        };
        for (const list of studentListByCourse(forSession(r.student_list ?? [], session), r.overview.list_cutoff_at)) {
            for (const row of list.rows) {
                const graded = !/workshop/i.test(row.parent_course_name ?? '');
                add(String(row.reference_number), list.parent_course_name, {
                    batch: row.certificate ? `${row.course_code} / ${row.certificate.course_code}` : row.course_code,
                    batches: [row, ...(row.certificate ? [row.certificate] : [])].map(c => ({
                        code: c.course_code,
                        result: graded ? c.result : null,
                        grade: graded ? gradeFor(c.result) : '-',
                    })),
                    result: graded ? row.result : null,
                    grade: graded ? gradeFor(row.result) : '-',
                });
            }
        }
        [...bookingByRef.keys()]
            .filter(ref => !seen.has(ref))
            .sort((a, b) => (Number(a) || 0) - (Number(b) || 0) || a.localeCompare(b))
            .forEach(ref => add(ref, NOT_IN_LIST, {}));
        sessionRows.forEach((row, i) => rows.push({ ...row, suggested: `${i + 1}${ceremonySuffix(session)}` }));
    }
    return rows;
};

/** Suggested numbers only (what the auto assign sends when nothing is edited). */
export const assignCeremonyNumbers = (r: ConvocationFinalReport): CeremonyNumber[] =>
    buildCeremonyRows(r).map(({ reference_number, suggested, session }) => ({ reference_number, ceremony_number: suggested, session }));

/**
 * Problems with edited numbers, by booking: empty, not "<n><session suffix>", or used twice.
 * Same rules the server checks. Case and spaces are ignored.
 */
export const ceremonyNumberErrors = (rows: { reference_number: string; session: number; value: string }[]): Record<string, string> => {
    const errors: Record<string, string> = {};
    const byNumber = new Map<string, string[]>();
    for (const r of rows) {
        const v = r.value.trim().toUpperCase();
        const suffix = ceremonySuffix(r.session);
        if (!v) { errors[r.reference_number] = 'Required'; continue; }
        if (!new RegExp(`^[1-9]\\d*${suffix}$`).test(v)) { errors[r.reference_number] = `Use a session ${r.session} number, like 1${suffix}`; continue; }
        byNumber.set(v, [...(byNumber.get(v) ?? []), r.reference_number]);
    }
    for (const [v, refs] of byNumber) {
        if (refs.length > 1) refs.forEach(ref => { errors[ref] = `${v} is used twice`; });
    }
    return errors;
};

/**
 * For late bookings: keep every booking's current number when it is a valid, unused number of its
 * session; every other booking (no number, invalid, or a repeat) gets the next number after the
 * highest kept one of its session, in the given (list) order. Nobody already numbered moves.
 */
export const keepCurrentNumbers = (rows: { reference_number: string; session: number; current: string }[]): Record<string, string> => {
    const out: Record<string, string> = {};
    const used = new Map<number, Set<number>>();
    const pending: typeof rows = [];
    for (const r of rows) {
        const suffix = ceremonySuffix(r.session);
        const m = new RegExp(`^([1-9]\\d*)${suffix}$`).exec(r.current.trim().toUpperCase());
        const set = used.get(r.session) ?? new Set<number>();
        used.set(r.session, set);
        if (m && !set.has(Number(m[1]))) {
            set.add(Number(m[1]));
            out[r.reference_number] = `${m[1]}${suffix}`;
        } else {
            pending.push(r);
        }
    }
    const next = new Map<number, number>();
    for (const r of pending) {
        const n = next.get(r.session) ?? Math.max(0, ...(used.get(r.session) ?? [])) + 1;
        out[r.reference_number] = `${n}${ceremonySuffix(r.session)}`;
        next.set(r.session, n + 1);
    }
    return out;
};
