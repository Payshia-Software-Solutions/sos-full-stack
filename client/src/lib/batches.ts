/**
 * Which batch (course_code, e.g. CPCC31) a booked/ordered course belongs to.
 *
 * Bookings and certificate orders store the parent course id in course_id / course_code and,
 * since Dec 2026, the exact batch in batch_codes. Admin screens used to guess the batch from the
 * student's current enrollments; this prefers the saved batch and only falls back to the guess.
 */

type EnrollmentLike = {
    id?: string | number;
    course_code?: string;
    parent_course_id?: string | number;
};

export function parseBatchCodes(batchCodes?: string | null): Set<string> {
    return new Set((batchCodes || '').split(',').map(s => s.trim()).filter(Boolean));
}

export interface BookedBatches<T> {
    /** Enrollments (batches) to show for this course */
    list: T[];
    /** true when the list comes from the saved batch_codes */
    fromSaved: boolean;
    /** true when nothing was saved and the student has several batches of this course */
    ambiguous: boolean;
}

/** Batches for one booked/ordered course id (a parent course id or a batch code). */
export function bookedBatchesFor<T extends EnrollmentLike>(
    enrollments: T[],
    courseId: string,
    batchCodes?: string | null
): BookedBatches<T> {
    const id = String(courseId).trim();
    const matched = enrollments.filter(e =>
        String(e.parent_course_id) === id || String(e.id) === id || String(e.course_code) === id
    );

    const saved = parseBatchCodes(batchCodes);
    if (saved.size > 0) {
        const savedMatched = matched.filter(e => saved.has(String(e.course_code)));
        if (savedMatched.length > 0) return { list: savedMatched, fromSaved: true, ambiguous: false };
    }
    return { list: matched, fromSaved: false, ambiguous: matched.length > 1 };
}

/** The number in a batch code, such as 35 for CPCC35. Newer batches have higher numbers. */
export const batchNumber = (code: string) => parseInt(code.replace(/\D/g, "")) || 0;
