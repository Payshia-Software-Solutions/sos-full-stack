import { LMS_API_URL } from '@/lib/config';
import type { ConvocationMedalSettings, MedalReportRow, MedalRule } from '../types';

const BASE = LMS_API_URL;

async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${BASE}${path}`, {
        cache: 'no-store',
        ...init,
        headers: init?.body ? { 'Content-Type': 'application/json', ...(init.headers || {}) } : init?.headers,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
    return data as T;
}

export const getMedalSettings = (convocationId: string) =>
    request<ConvocationMedalSettings>(`/convocations/${convocationId}/medal-rules`);

export const saveCourseRules = async (convocationId: string, parentCourseId: string, rules: MedalRule[]): Promise<MedalRule[]> =>
    (await request<{ rules: MedalRule[] }>(`/convocations/${convocationId}/medal-rules/${parentCourseId}`, {
        method: 'PUT',
        body: JSON.stringify({ rules }),
    })).rules;

export const applyDefaultRules = async (convocationId: string, parentCourseId: string): Promise<MedalRule[]> =>
    (await request<{ rules: MedalRule[] }>(`/convocations/${convocationId}/medal-rules/${parentCourseId}/defaults`, { method: 'POST' })).rules;

export const setMedalMode = async (convocationId: string, mode: 'generate' | 'auto'): Promise<void> => {
    await request(`/convocations/${convocationId}/medal-mode`, { method: 'PUT', body: JSON.stringify({ medal_mode: mode }) });
};

export const generateMedals = (convocationId: string) =>
    request<{ deleted: number; inserted: number; batches: number }>(`/convocations/${convocationId}/generate-medals`, { method: 'POST' });

export const getMedalReport = async (convocationId: string): Promise<MedalReportRow[]> =>
    (await request<{ rows: MedalReportRow[] }>(`/convocations/${convocationId}/medal-report`)).rows;

const MEDAL_REPORT_HEADER = ['Ref #', 'Ceremony #', 'Student ID', 'Name on Certificate', 'Session', 'Course', 'Batch Code', 'Batch Name', 'Result (%)', 'Medal', 'Source'];

/** CSV text for the medal report: every value quoted, quotes doubled, result with 2 decimals. */
export const medalReportCsv = (rows: MedalReportRow[]): string => {
    const quote = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = rows.map(r => [
        r.reference_number, r.ceremony_number, r.student_number, r.name_on_certificate, r.session,
        r.parent_course_name, r.course_code, r.batch_name, Number(r.result).toFixed(2), r.medal_name, r.source,
    ].map(quote).join(','));
    return [MEDAL_REPORT_HEADER.join(','), ...lines].join('\n');
};
