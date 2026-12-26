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

export interface DashboardFinance {
    this_month: number;
    last_month_to_date: number;
    last_month: number;
    outstanding: number;
    generated_at: string;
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
export const getDashboardFinance = () => getJson<DashboardFinance>('/admin-dashboard/finance/');

/** Percentage change, or null when there is nothing to compare against. */
export const percentChange = (current: number, previous: number): number | null =>
    previous > 0 ? Math.round(((current - previous) / previous) * 100) : null;
