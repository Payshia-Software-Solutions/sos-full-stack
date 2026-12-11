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

/** Save ceremony numbers in the final student list order and confirm those bookings (separate action). */
export const assignConvocationCeremonyNumbers = (convocationId: string, numbers: CeremonyNumber[]): Promise<{ count: number }> =>
    post(`${LMS_API_URL}/convocations/${convocationId}/assign-ceremony-numbers/`, {
        numbers: numbers.map(({ reference_number, ceremony_number }) => ({ reference_number, ceremony_number })),
    });

/** Undo finalize: students see "Not Finalized" again. Bookings are not changed. */
export const unfinalizeConvocationList = (convocationId: string): Promise<{ finalized_at: null }> =>
    post(`${LMS_API_URL}/convocations/${convocationId}/unfinalize-list/`);
