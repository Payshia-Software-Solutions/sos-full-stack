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

/** Save the ceremony numbers, confirm the bookings and mark the convocation list finalized. */
export const finalizeConvocationList = (convocationId: string, numbers: CeremonyNumber[]): Promise<{ finalized_at: string; count: number }> =>
    post(`${LMS_API_URL}/convocations/${convocationId}/finalize-list/`, {
        numbers: numbers.map(({ reference_number, ceremony_number }) => ({ reference_number, ceremony_number })),
    });

/** Students see "Not Finalized" again; stored numbers stay. */
export const unfinalizeConvocationList = (convocationId: string): Promise<{ finalized_at: null }> =>
    post(`${LMS_API_URL}/convocations/${convocationId}/unfinalize-list/`);
