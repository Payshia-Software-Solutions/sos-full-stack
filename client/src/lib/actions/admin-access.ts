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

/** The pages to save, and the admin who saves them */
interface SavedByAdmin {
    pages: string[] | null;
    admin_username: string;
    admin_password: string;
}

/** A new account, or a student who becomes staff */
export type NewStaff = { userlevel: string } & (
    | { username: string; fname: string; lname: string; phone: string; email: string; password: string }
    | { student_username: string }
);

export const findStudent = (username: string) =>
    request<{ username: string; fname: string; lname: string }>(`student/${encodeURIComponent(username)}/`);

export const createStaff = (payload: NewStaff & SavedByAdmin) => request<{ id: string }>('', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
});

/** The user level Student ends the staff access. */
export const saveStaffAccess = (userId: string, payload: {
    userlevel: string;
} & SavedByAdmin) => request<{ pages: string[] | null; userlevel: string }>(`${userId}/`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
});
