import { LMS_API_URL } from '@/lib/config';
import { timeLoad } from '@/lib/load-time';
import type { MedalReportRow } from '../types';

export type ReportItemCounts = Record<
    'garland' | 'scroll' | 'graduation_cloth' | 'certificate_file' | 'photo_package' | 'video_360' | 'refreshments'
    | 'student_seats' | 'parent_seats' | 'vip_seats' | 'additional_seats' | 'refreshment_tokens',
    number
>;

export interface StudentListRow {
    reference_number: string; student_number: string; name_on_certificate: string | null; session: number | string;
    parent_course_name: string | null; course_code: string; batch_name: string | null; result: number; medals: string[];
    /** Booking date; after the convocation's list cutoff the booking goes to the bottom of the list. */
    registered_at?: string | null;
    ceremony_number?: string | null;
    name_with_initials?: string | null;
}

/** Management summary of one convocation, as returned by GET /convocations/{id}/final-report. */
export interface ConvocationFinalReport {
    overview: { convocation_name: string; held_on: string; session_count: number; generated_at: string; list_cutoff_at?: string | null };
    bookings: {
        total_active: number;
        by_session: Record<string, number>;
        by_registration_status: Record<string, number>;
        by_payment_status: Record<string, number>;
    };
    finance: { payable: number; paid: number; due: number; packages: number; additional_seats: number; refreshment_tokens: number };
    packages: { package_id: number | string | null; package_name: string; price: number; bookings: number; by_session: Record<string, number>; payable: number }[];
    items: { by_session: Record<string, ReportItemCounts>; total: ReportItemCounts };
    medals: {
        by_type: { medal_type_id: number; name: string; total: number; auto: number; manual: number }[];
        by_course: { parent_course_name: string; medal_name: string; count: number }[];
    };
    courses: { parent_course_id: number; course_name: string; bookings: number }[];
    medal_list: MedalReportRow[];
    /** One row per active booking and batch, all its medals merged. */
    student_list: StudentListRow[];
    bookings_detail: {
        reference_number: string; ceremony_number: string | null; student_number: string; name_on_certificate: string | null;
        session: number; package_name: string; courses: string; additional_seats: number; refreshment_tokens: number;
        payable: number; paid: number; due: number; payment_status: string; registration_status: string; active: boolean; medals: string; registered_at?: string | null;
    }[];
}

/** For LoadingProgress: the report takes about half a minute */
export const finalReportLoadKey = (convocationId: string) => `final-report-${convocationId}`;

export const getFinalReport = (convocationId: string): Promise<ConvocationFinalReport> => timeLoad(finalReportLoadKey(convocationId), async () => {
    const response = await fetch(`${LMS_API_URL}/convocations/${convocationId}/final-report`, { cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Could not load the final report (${response.status})`);
    return data as ConvocationFinalReport;
});
