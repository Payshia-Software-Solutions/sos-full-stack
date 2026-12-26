import { LMS_API_URL } from "@/lib/config";

import type { PaymentRequest, CreatePaymentPayload } from '../types';

const PAYMENT_API_BASE_URL = LMS_API_URL;
const QA_API_BASE_URL = LMS_API_URL;

// Payment Requests
export interface PaymentRequestQuery {
    search?: string;
    payment_status?: string;
    payment_reson?: string;
    number_type?: string;
    sort?: string;
    direction?: 'asc' | 'desc';
    page: number;
    page_size: number;
}

/** One page of requests. The server searches, filters and sorts. */
export const searchPaymentRequests = async (query: PaymentRequestQuery): Promise<{ rows: PaymentRequest[]; total: number }> => {
    const params = new URLSearchParams();
    Object.entries(query).forEach(([key, value]) => {
        if (value !== undefined && value !== '') params.set(key, String(value));
    });
    const response = await fetch(`${PAYMENT_API_BASE_URL}/payment-portal-requests/search/?${params}`);
    if (!response.ok) throw new Error(`The server could not load the payment requests (error ${response.status}).`);
    return response.json();
};

export interface PaymentRequestCount {
    payment_status: PaymentRequest['payment_status'];
    payment_reson: string;
    count: number;
}

export const getPaymentRequestCounts = async (): Promise<PaymentRequestCount[]> => {
    const response = await fetch(`${PAYMENT_API_BASE_URL}/payment-portal-requests/counts/`);
    if (!response.ok) throw new Error(`The server could not count the payment requests (error ${response.status}).`);
    return response.json();
};

export const checkDuplicateSlips = async (hashValue: string): Promise<PaymentRequest[]> => {
    if (!hashValue) return [];
    const response = await fetch(`${PAYMENT_API_BASE_URL}/payment-portal-requests/check-hash?hashValue=${hashValue}`);
     if (response.status === 404) {
        return []; 
    }
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to check for duplicate slips' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    return response.json();
};

export const createStudentPayment = async (payload: CreatePaymentPayload): Promise<any> => {
    const response = await fetch(`${QA_API_BASE_URL}/student-payments-new`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to create student payment record.' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    return response.json();
};

export const updatePaymentRequestStatus = async (request: PaymentRequest, status: 'Approved' | 'Rejected'): Promise<any> => {
    const response = await fetch(`${PAYMENT_API_BASE_URL}/payment-portal-requests/update-status/${request.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payment_status: status })
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to update payment request status.' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    return response.json();
};

export const checkStudentPaymentExists = async (studentId: string, courseCode: string): Promise<boolean> => {
    const response = await fetch(`${QA_API_BASE_URL}/student-payments-new/check-payment?student_id=${studentId}&course_code=${courseCode}`);
    if (!response.ok) {
        return false;
    }
    const data = await response.json();
    return Array.isArray(data) && data.length > 0;
};
