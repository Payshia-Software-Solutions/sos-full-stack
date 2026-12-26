import { LMS_API_URL } from '@/lib/config';
import type { CeremonyNumber } from '../convocation/ceremony-numbers';

const post = async (url: string, body?: unknown) => {
    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
    return data;
};

/** Mark the convocation list finalized (flag only): students see ceremony numbers. Bookings are not changed. */
export const finalizeConvocationList = (convocationId: string): Promise<{ finalized_at: string }> =>
    post(`${LMS_API_URL}/convocations/${convocationId}/finalize-list/`);

const numbersBody = (numbers: CeremonyNumber[], mode: 'all' | 'validate' | 'chunk') => ({
    mode,
    numbers: numbers.map(({ reference_number, ceremony_number }) => ({ reference_number, ceremony_number })),
});

/** Save ceremony numbers and confirm those bookings in one request (payment untouched). */
export const assignConvocationCeremonyNumbers = (convocationId: string, numbers: CeremonyNumber[]): Promise<{ count: number }> =>
    post(`${LMS_API_URL}/convocations/${convocationId}/assign-ceremony-numbers/`, numbersBody(numbers, 'all'));

/**
 * Same as assignConvocationCeremonyNumbers, with progress: the full set is checked first (nothing saved
 * if it is wrong), then saved in batches. onProgress gets (saved, total) after each batch.
 */
export const assignCeremonyNumbersWithProgress = async (
    convocationId: string, numbers: CeremonyNumber[], onProgress: (saved: number, total: number) => void, batchSize = 50,
): Promise<{ count: number }> => {
    const url = `${LMS_API_URL}/convocations/${convocationId}/assign-ceremony-numbers/`;
    onProgress(0, numbers.length);
    await post(url, numbersBody(numbers, 'validate'));
    for (let i = 0; i < numbers.length; i += batchSize) {
        const part = numbers.slice(i, i + batchSize);
        try {
            await post(url, numbersBody(part, 'chunk'));
        } catch (e) {
            throw new Error(`Stopped after ${i} of ${numbers.length} saved: ${(e as Error).message}. Run Assign again to finish.`);
        }
        onProgress(Math.min(i + batchSize, numbers.length), numbers.length);
    }
    return { count: numbers.length };
};

/** Remove every ceremony number of the convocation's active bookings and set them back to pending. */
export const clearConvocationCeremonyNumbers = (convocationId: string): Promise<{ count: number }> =>
    post(`${LMS_API_URL}/convocations/${convocationId}/clear-ceremony-numbers/`);

/** Undo finalize: students see "Not Finalized" again. Bookings are not changed. */
export const unfinalizeConvocationList = (convocationId: string): Promise<{ finalized_at: null }> =>
    post(`${LMS_API_URL}/convocations/${convocationId}/unfinalize-list/`);

/** Set the student list cutoff ("YYYY-MM-DD" = end of that day), or clear it with null. */
export const setConvocationListCutoff = (convocationId: string, cutoff: string | null): Promise<{ list_cutoff_at: string | null }> =>
    post(`${LMS_API_URL}/convocations/${convocationId}/list-cutoff/`, { cutoff });
