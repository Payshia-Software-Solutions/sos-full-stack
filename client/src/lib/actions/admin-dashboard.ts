import { LMS_API_URL } from "@/lib/config";

export interface QueueStat {
    count: number;
    new_this_week: number;
    oldest_days: number | null;
}

export type QueueKey =
    | 'tickets_unassigned'
    | 'account_activations'
    | 'payment_requests'
    | 'kyc'
    | 'profile_edits'
    | 'certificate_orders'
    | 'delivery_processing'
    | 'delivery_packed'
    | 'winpharma_grading';

export interface DashboardSummary {
    queues: Record<QueueKey, QueueStat>;
    tickets: Record<string, number>;
    leads: {
        total: number;
        new_this_week: number;
        follow_up: number;
        converted: number;
        conversion_rate: number;
    };
    generated_at: string;
}

export interface MonthTotal {
    /** "2026-12" */
    month: string;
    total: number;
}

export interface DashboardBatch {
    id: number;
    course_code: string;
    course_name: string;
    completion_date: string | null;
    students: number;
    new_this_week: number;
}

export interface DashboardConvocation {
    id: number;
    name: string;
    held_on: string;
    /** Below 0 when it was held already */
    days_left: number;
    accept_booking: boolean;
    booked: number;
    unpaid: number;
    part_paid: number;
    guest_seats: number;
    /** limit 0: no limit is set */
    sessions: { session: number; booked: number; limit: number; guest_seats: number }[];
    /** For each session, not for the ceremony */
    guest_seat_limit: number;
    refreshments: number;
    refreshment_limit: number;
    new_this_week: number;
    received: number;
    /** Still to collect from bookings that are not fully paid */
    due: number;
    /** Bookings with a ceremony number, with a certificate, and with a printed certificate */
    numbered: number;
    issued: number;
    printed: number;
    /** Most booked first */
    packages: { name: string; booked: number }[];
}

const getJson = async <T>(path: string): Promise<T> => {
    const response = await fetch(`${LMS_API_URL}${path}`);
    if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error || `Request failed with status ${response.status}`);
    }
    return response.json();
};

export const getDashboardSummary = () => getJson<DashboardSummary>('/admin-dashboard/summary/');
export const getDashboardIncome = () => getJson<MonthTotal[]>('/admin-dashboard/income/');
export const getDashboardEnrollments = () => getJson<MonthTotal[]>('/admin-dashboard/enrollments/');
export const getDashboardBatches = () => getJson<DashboardBatch[]>('/admin-dashboard/batches/');
export const getConvocationSummary = (id: string) => getJson<DashboardConvocation | null>(`/admin-dashboard/convocation/${id}/`);
export const getDashboardConvocation = () => getJson<DashboardConvocation | null>('/admin-dashboard/convocation/');

/** Percentage change, or null when there is nothing to compare against. */
export const percentChange = (current: number, previous: number): number | null =>
    previous > 0 ? Math.round(((current - previous) / previous) * 100) : null;
