import { LMS_API_URL } from "@/lib/config";
import type { AdminAccess } from "@/lib/admin-pages";

export interface StaffAccess {
    id: string;
    username: string;
    fname: string;
    lname: string;
    userlevel: string;
    /** null means full access */
    pages: string[] | null;
    updated_by: string | null;
    updated_at: string | null;
}

const request = async <T>(path: string, init?: RequestInit): Promise<T> => {
    const response = await fetch(`${LMS_API_URL}/admin-access/${path}`, { cache: 'no-store', ...init });
    const body = await response.json().catch(() => null);
    if (!response.ok || body === null) {
        throw new Error(body?.error || `Request failed with status ${response.status}`);
    }
    return body;
};

export const getAdminAccess = (userId: string) => request<AdminAccess>(`${userId}/`);

export const getStaffAccess = () => request<StaffAccess[]>('');

export const saveStaffAccess = (userId: string, payload: {
    pages: string[] | null;
    admin_username: string;
    admin_password: string;
}) => request<{ pages: string[] | null }>(`${userId}/`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
});
