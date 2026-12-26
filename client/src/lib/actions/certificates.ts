import { LMS_API_URL } from "@/lib/config";
import { timeLoad } from '@/lib/load-time';
import type { UpdateCertificateNamePayload, ConvocationRegistration, ConvocationMedalType, CertificateOrder, SendSmsPayload, ConvocationCourse, EligibleConvocationCourse, UpdateConvocationCoursesPayload, UserCertificatePrintStatus, UpdateCertificateOrderCoursesPayload, GenerateCertificatePayload, CreateCertificateOrderPayload, ConvocationCeremony, ConvocationPackage, ParentCourse, SessionCount, TcPaymentRecord, GeneratedCertificateBatchInfo } from '../types';

const QA_API_BASE_URL = LMS_API_URL;


// Helper type for form values passed from the component
type CeremonyFormData = {
    convocation_name: string;
    held_on: string;
    session_count: number;
    parent_seats: number;
    parent_seat_price?: number;
    refreshment_tokens?: number;
    refreshment_token_price?: number;
    student_seats: number;
    session_2: number;
    accept_booking: boolean;
    created_by: string;
    /** YYYY-MM-DD (end of that day) or '' to clear. Leave out to keep the saved cutoff as it is. */
    list_cutoff_at?: string;
};


export const updateCertificateName = async (payload: UpdateCertificateNamePayload): Promise<any> => {
    const { student_number } = payload;
    const response = await fetch(`${QA_API_BASE_URL}/userFullDetails/update-certificate-name/${student_number}`, {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload)
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: `Update failed. Status: ${response.status}` }));
        throw new Error(errorData.message || 'Update failed');
    }
    return response.json();
}

// Convocation Registrations
export const getConvocationRegistrations = async (ceremonyId?: string): Promise<ConvocationRegistration[]> => {
    const endpoint = ceremonyId 
        ? `${QA_API_BASE_URL}/convocation-registrations/convocation/${ceremonyId}`
        : `${QA_API_BASE_URL}/convocation-registrations`;

    const response = await fetch(endpoint);
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to fetch convocation registrations' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    return response.json();
}

/** Lean list for the name-edits page: names and phone per active booking of one convocation. */
export type ConvocationNameRow = Pick<ConvocationRegistration, 'registration_id' | 'reference_number' | 'student_number' | 'convocation_id' | 'name_on_certificate' | 'name_with_initials' | 'telephone_1'>;

export const getConvocationNameRows = async (ceremonyId: string): Promise<ConvocationNameRow[]> => {
    const response = await fetch(`${QA_API_BASE_URL}/convocation-registrations/convocation/${ceremonyId}/names`);
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to fetch convocation names' }));
        throw new Error(errorData.message || errorData.error || `Request failed with status ${response.status}`);
    }
    return response.json();
}

/** The convocation held last and its name list, in one request. */
export const getLatestConvocationNameRows = async (): Promise<{ convocation_id: number | null; rows: ConvocationNameRow[] }> => {
    const response = await fetch(`${QA_API_BASE_URL}/convocation-registrations/convocation/latest/names`);
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to fetch convocation names' }));
        throw new Error(errorData.message || errorData.error || `Request failed with status ${response.status}`);
    }
    return response.json();
}

export const getConvocationRegistrationsByStudent = async (studentNumber: string): Promise<ConvocationRegistration[]> => {
    const response = await fetch(`${QA_API_BASE_URL}/convocation-registrations/get-records-student-number/${studentNumber}`);
    if (response.status === 404) {
        return []; // No bookings found is a valid state
    }
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: `Failed to fetch bookings for student ${studentNumber}` }));
        throw new Error(errorData.message || 'Request failed');
    }
    const data = await response.json();
    // The API might return a single object or an array of objects.
    if (!data) return [];
    return Array.isArray(data) ? data : [data];
}


export const createConvocationRegistration = async (payload: FormData): Promise<any> => {
    const response = await fetch(`${QA_API_BASE_URL}/convocation-registrations`, {
        method: 'POST',
        body: payload,
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: `Convocation registration failed. Status: ${response.status}` }));
        throw new Error(errorData.error || errorData.message || 'Convocation registration failed');
    }
    return response.json();
};

export const updateConvocationBooking = async (id: string, payload: any): Promise<any> => {
    const response = await fetch(`${QA_API_BASE_URL}/convocation-registrations/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to update booking' }));
        throw new Error(errorData.message || 'Failed to update booking');
    }
    return response.json();
};

export const updateConvocationPayment = async (registrationId: string, payload: { payment_status: string; payment_amount: number; created_by: string }): Promise<any> => {
    const response = await fetch(`${QA_API_BASE_URL}/convocation-registrations/payment/${registrationId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to update payment' }));
        throw new Error(errorData.message || 'Failed to update payment');
    }
    return response.json();
};

export const updateConvocationPackage = async (registrationId: string, packageId: string): Promise<any> => {
    const params = new URLSearchParams();
    params.append('package_id', packageId);

    const response = await fetch(`${QA_API_BASE_URL}/convocation-registrations/${registrationId}/update-package/`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString()
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to update package' }));
        throw new Error(errorData.message || 'Failed to update package');
    }
    return response.json();
};

export const updateCeremonyNumber = async (registrationId: string, ceremonyNumber: string): Promise<any> => {
    const response = await fetch(`${QA_API_BASE_URL}/convocation-registrations/ceremony-number/${registrationId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ceremony_number: ceremonyNumber })
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to update ceremony number' }));
        throw new Error(errorData.message || 'Failed to update ceremony number');
    }
    return response.json();
};


// Convocation Ceremonies
export const getConvocationCeremonies = async (): Promise<ConvocationCeremony[]> => {
    const response = await fetch(`${QA_API_BASE_URL}/convocations`);
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to fetch convocation ceremonies' }));
        throw new Error(errorData.message || 'Request failed');
    }
    return response.json();
};

export const getCeremonyById = async (id: string): Promise<ConvocationCeremony> => {
    const response = await fetch(`${QA_API_BASE_URL}/convocations/${id}`);
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: `Failed to fetch ceremony with id ${id}`}));
        throw new Error(errorData.message || 'Failed to fetch ceremony details');
    }
    return response.json();
};


export const createConvocationCeremony = async (data: CeremonyFormData): Promise<ConvocationCeremony> => {
    const payload = {
        convocation_name: data.convocation_name,
        held_on: `${data.held_on} 00:00:00`,
        session_count: String(data.session_count),
        parent_seats: String(data.parent_seats),
        parent_seat_price: String(data.parent_seat_price ?? 750),
        refreshment_tokens: String(data.refreshment_tokens ?? 0),
        refreshment_token_price: String(data.refreshment_token_price ?? 0),
        student_seats: String(data.student_seats),
        session_2: String(data.session_2),
        created_by: data.created_by,
        created_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
        accept_booking: data.accept_booking ? '1' : '0',
        ...(data.list_cutoff_at !== undefined ? { list_cutoff_at: data.list_cutoff_at } : {}),
    };
    
    const response = await fetch(`${QA_API_BASE_URL}/convocations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to create ceremony' }));
        throw new Error(errorData.message || 'Request failed');
    }
    return response.json();
};

export const updateConvocationCeremony = async (id: string, data: CeremonyFormData): Promise<ConvocationCeremony> => {
     const payload = {
        convocation_name: data.convocation_name,
        held_on: `${data.held_on} 00:00:00`,
        session_count: String(data.session_count),
        parent_seats: String(data.parent_seats),
        parent_seat_price: String(data.parent_seat_price ?? 750),
        refreshment_tokens: String(data.refreshment_tokens ?? 0),
        refreshment_token_price: String(data.refreshment_token_price ?? 0),
        student_seats: String(data.student_seats),
        session_2: String(data.session_2),
        created_by: data.created_by,
        accept_booking: data.accept_booking ? '1' : '0',
        ...(data.list_cutoff_at !== undefined ? { list_cutoff_at: data.list_cutoff_at } : {}),
    };
    
    const response = await fetch(`${QA_API_BASE_URL}/convocations/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to update ceremony' }));
        throw new Error(errorData.message || 'Request failed');
    }
    return response.json();
};

export const deleteConvocationCeremony = async (id: string): Promise<void> => {
    const response = await fetch(`${QA_API_BASE_URL}/convocations/${id}`, {
        method: 'DELETE',
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to delete ceremony' }));
        throw new Error(errorData.message || 'Request failed');
    }
};

export const getConvocationSessionCounts = async (ceremonyId: string): Promise<SessionCount[]> => {
    const response = await fetch(`${QA_API_BASE_URL}/convocation-registrations/get-counts-by-sessions/${ceremonyId}`);
    if (response.status === 404) {
        return [];
    }
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: `Failed to fetch session counts for ceremony ${ceremonyId}` }));
        throw new Error(errorData.message || 'Request failed');
    }
    return response.json();
};

// Convocation Packages
export const getPackagesByCeremony = async (ceremonyId: string): Promise<ConvocationPackage[]> => {
    const endpoint = ceremonyId 
        ? `${QA_API_BASE_URL}/packages/convocation/${encodeURIComponent(ceremonyId)}`
        : `${QA_API_BASE_URL}/packages`;
    const response = await fetch(endpoint);
    if (response.status === 404) return [];
    if (!response.ok) throw new Error('Failed to fetch packages');
    const packages: ConvocationPackage[] = await response.json();
    if (!ceremonyId) {
        return [...packages].sort((a, b) => (parseFloat(a.price) || 0) - (parseFloat(b.price) || 0));
    }
    return packages.filter(pkg => String(pkg.convocation_id) === String(ceremonyId)).sort((a, b) => (parseFloat(a.price) || 0) - (parseFloat(b.price) || 0));
};

export const createPackage = async (data: FormData): Promise<ConvocationPackage> => {
    const response = await fetch(`${QA_API_BASE_URL}/packages`, {
        method: 'POST',
        body: data,
    });
    if (!response.ok) {
        const error = await response.json().catch(() => ({ message: 'Failed to create package' }));
        throw new Error(error.message);
    }
    return response.json();
};

export const updatePackage = async (packageId: string, data: FormData): Promise<ConvocationPackage> => {
    const response = await fetch(`${QA_API_BASE_URL}/packages/${packageId}`, {
        method: 'POST',
        body: data,
    });
    if (!response.ok) {
        const error = await response.json().catch(() => ({ message: 'Failed to update package' }));
        throw new Error(error.message);
    }
    return response.json();
};

export const deletePackage = async (packageId: string): Promise<void> => {
    const response = await fetch(`${QA_API_BASE_URL}/packages/${packageId}`, {
        method: 'DELETE',
    });
    if (!response.ok) {
        const error = await response.json().catch(() => ({ message: 'Failed to delete package' }));
        throw new Error(error.message);
    }
};

// --- Certificate Orders ---
export const getCertificateOrders = async (): Promise<CertificateOrder[]> => {
    const response = await fetch(`${QA_API_BASE_URL}/certificate-orders`);
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to fetch certificate orders' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    return response.json();
};

export const getCertificateOrdersByStudent = async (studentNumber: string): Promise<CertificateOrder[]> => {
    const response = await fetch(`${QA_API_BASE_URL}/certificate-orders/student/${studentNumber}`);
    if (response.status === 404) {
        return [];
    }
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: `Failed to fetch certificate orders for ${studentNumber}` }));
        throw new Error(errorData.message || `Request failed`);
    }
    return response.json();
};

export const createCertificateOrder = async (payload: FormData): Promise<{ reference_number: string; id: string; }> => {
    const response = await fetch(`${QA_API_BASE_URL}/certificate-orders/`, {
        method: 'POST',
        body: payload,
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: `Certificate order creation failed. Status: ${response.status}` }));
        throw new Error(errorData.error || errorData.message || 'Certificate order creation failed');
    }
    return response.json();
};

export const deleteCertificateOrder = async (orderId: string): Promise<void> => {
    const response = await fetch(`${QA_API_BASE_URL}/certificate-orders/${orderId}`, {
        method: 'DELETE',
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: `Failed to delete order. Status: ${response.status}` }));
        throw new Error(errorData.message || 'Failed to delete certificate order');
    }
};

export const updateCertificateOrderCourses = async (payload: UpdateCertificateOrderCoursesPayload): Promise<{ status: string; message: string; id: string; }> => {
    const { orderId, courseCodes } = payload;
    const response = await fetch(`${QA_API_BASE_URL}/certificate-orders/update-courses/${orderId}`, {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ course_code: courseCodes })
    });

    if (!response.ok) {
       const errorData = await response.json().catch(() => ({ error: `Failed to update courses. Status: ${response.status}` }));
       throw new Error(errorData.error || 'Failed to update courses');
    }
    return response.json();
};

export interface UpdateCertificateOrderStatusPayload {
    orderId: string;
    status: string;
    tracking_number?: string;
    courier_service?: string;
}

export const updateCertificateOrderStatus = async (payload: UpdateCertificateOrderStatusPayload): Promise<{ status: string; message: string; }> => {
    const { orderId, status, tracking_number, courier_service } = payload;
    const response = await fetch(`${QA_API_BASE_URL}/certificate-orders/update-status/${orderId}`, {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status, tracking_number, courier_service })
    });

    if (!response.ok) {
       const errorData = await response.json().catch(() => ({ error: `Failed to update status. Status: ${response.status}` }));
       throw new Error(errorData.error || 'Failed to update status');
    }
    return response.json();
};

export const markCertificatePrinted = async (certificateId: string, printBy?: string): Promise<{ success: boolean; updated: number }> => {
    const response = await fetch(`${QA_API_BASE_URL}/user_certificate_print_status/mark-printed/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ certificate_id: certificateId, print_by: printBy || 'Admin' }),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: `Failed to update print status. Status: ${response.status}` }));
        throw new Error(errorData.error || 'Failed to update print status');
    }
    return response.json();
};

export const getCertificatePrintStatusForStudents = async (studentNumbers: string[], fallbackConcurrency = 6): Promise<UserCertificatePrintStatus[]> => {
    if (studentNumbers.length === 0) return [];
    try {
        const response = await fetch(`${QA_API_BASE_URL}/user_certificate_print_status/by-students/`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ student_numbers: studentNumbers }),
        });
        if (response.ok) {
            const data = await response.json();
            if (Array.isArray(data)) return data;
        }
    } catch (e) {
        // fall through to the per-student fallback
    }

    // Fallback for servers without the batch endpoint: per-student requests, a few at a time.
    const results: UserCertificatePrintStatus[] = [];
    let next = 0;
    const worker = async () => {
        while (next < studentNumbers.length) {
            const sn = studentNumbers[next++];
            try {
                const { certificateStatus } = await getUserCertificatePrintStatus(sn);
                results.push(...(certificateStatus || []));
            } catch (e) {
                console.error(`Failed to load certificate status for ${sn}`, e);
            }
        }
    };
    await Promise.all(Array.from({ length: Math.min(fallbackConcurrency, studentNumbers.length) }, worker));
    return results;
};

export type MarkPrintedItem =
    | { type: 'Certificate'; certificate_id: string }
    | { type: 'Transcript'; student_number: string; course_code: string };

// Mark many certificates / transcripts as printed in one request.
export const markDocumentsPrinted = async (items: MarkPrintedItem[], printBy?: string): Promise<{ success: boolean; failed: number }> => {
    const response = await fetch(`${QA_API_BASE_URL}/user_certificate_print_status/mark-printed/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items, print_by: printBy || 'Admin' }),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: `Failed to update print status. Status: ${response.status}` }));
        throw new Error(errorData.error || 'Failed to update print status');
    }
    return response.json();
};

export const markTranscriptPrinted = async (studentNumber: string, courseCode: string, printBy?: string): Promise<{ success: boolean; certificate_id: string; created: boolean }> => {
    const response = await fetch(`${QA_API_BASE_URL}/user_certificate_print_status/mark-printed/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'Transcript', student_number: studentNumber, course_code: courseCode, print_by: printBy || 'Admin' }),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: `Failed to update transcript print status. Status: ${response.status}` }));
        throw new Error(errorData.error || 'Failed to update transcript print status');
    }
    return response.json();
};

export const getUserCertificatePrintStatus = async (studentNumber: string, courseCode?: string): Promise<{ certificateStatus: UserCertificatePrintStatus[] }> => {
    let url = `${QA_API_BASE_URL}/user_certificate_print_status?studentNumber=${studentNumber}`;
    if (courseCode) {
        url += `&courseCode=${courseCode}`;
    }
    const response = await fetch(url);
    
    if (response.status === 404) {
        return { certificateStatus: [] };
    }
    
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: `Failed to fetch certificate status. Status: ${response.status}` }));
        throw new Error(errorData.error || 'Failed to fetch certificate status');
    }
    
    const data = await response.json();
    return Array.isArray(data) ? { certificateStatus: data } : data;
};

export const getCoursesForFilter = async (): Promise<ConvocationCourse[]> => {
    const response = await fetch(`${QA_API_BASE_URL}/parent-main-course`);
    if (!response.ok) {
        throw new Error('Failed to fetch courses');
    }
    return response.json();
};

/** For LoadingProgress: the check of all bookings takes several seconds */
export const eligibleCoursesLoadKey = (ceremonyId: string) => `eligible-courses-${ceremonyId}`;

export const getEligibleConvocationCourses = (ceremonyId: string): Promise<EligibleConvocationCourse[]> => timeLoad(eligibleCoursesLoadKey(ceremonyId), async () => {
    const response = await fetch(`${QA_API_BASE_URL}/convocation-registrations/eligible-courses/${ceremonyId}/`);
    const data = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(data)) throw new Error(data?.error || 'Failed to load the newly eligible courses');
    return data;
});

export const updateConvocationCourses = async (payload: UpdateConvocationCoursesPayload): Promise<{ status: string; message: string; registration_id: string; }> => {
    const { registrationId, courseIds, batchCodes } = payload;
    const response = await fetch(`${QA_API_BASE_URL}/convocation-registrations/update-courses/${registrationId}`, {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ course_id: courseIds, batch_codes: batchCodes })
    });

    if (!response.ok) {
       const errorData = await response.json().catch(() => ({ error: `Failed to update courses. Status: ${response.status}` }));
       throw new Error(errorData.error || 'Failed to update courses');
    }
    return response.json();
};

export const generateCertificate = async (payload: GenerateCertificatePayload): Promise<any> => {
    const response = await fetch(`${QA_API_BASE_URL}/booking-updates/generate-certificate`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to generate certificate' }));
        throw new Error(errorData.error || errorData.message || 'Failed to generate certificate');
    }
    return response.json();
};

export const getCertificateTemplate = async (courseCode: string, docType: string = 'Certificate'): Promise<any> => {
    if (!courseCode) return { success: false, message: 'No course code provided' };
    const response = await fetch(`${QA_API_BASE_URL}/certificate-templates/${courseCode}?doc_type=${docType}`);
    if (!response.ok) {
        throw new Error('Failed to fetch certificate template');
    }
    return response.json();
};

export const saveCertificateTemplate = async (payload: any): Promise<any> => {
    const response = await fetch(`${QA_API_BASE_URL}/certificate-templates`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
    });
    if (!response.ok) {
        throw new Error('Failed to save certificate template');
    }
    return response.json();
};

export const getCertificatePrintStatusById = async (certificateId: string): Promise<UserCertificatePrintStatus | null> => {
    if (!certificateId) return null;
    
    // 1. Try fetching by certificateId query parameter
    try {
        const response = await fetch(`${QA_API_BASE_URL}/user_certificate_print_status/?certificateId=${encodeURIComponent(certificateId)}`);
        if (response.ok) {
            const data = await response.json();
            if (Array.isArray(data) && data.length > 0) {
                return data[0];
            }
            if (data && !data.error && (data.id || data.student_number || data.certificate_id)) {
                return data;
            }
        }
    } catch (e) {}

    // 2. Try fetching by certificate-print-status by-certificate_id endpoint
    try {
        const response = await fetch(`${QA_API_BASE_URL}/certificate-print-status/by-certificate_id/${encodeURIComponent(certificateId)}/`);
        if (response.ok) {
            const data = await response.json();
            if (Array.isArray(data) && data.length > 0) {
                return data[0];
            }
            if (data && !data.error && (data.id || data.student_number || data.certificate_id)) {
                return data;
            }
        }
    } catch (e) {}

    // 3. Try fetching by studentNumber parameter
    try {
        const response = await fetch(`${QA_API_BASE_URL}/user_certificate_print_status/?studentNumber=${encodeURIComponent(certificateId)}`);
        if (response.ok) {
            const data = await response.json();
            if (Array.isArray(data) && data.length > 0) {
                return data[0];
            }
            if (data && !data.error && (data.id || data.student_number || data.certificate_id)) {
                return data;
            }
        }
    } catch (e) {}

    // 4. Fallback: Try fetching by direct record ID endpoint
    try {
        const directRes = await fetch(`${QA_API_BASE_URL}/user_certificate_print_status/${encodeURIComponent(certificateId)}/`);
        if (directRes.ok) {
            const directData = await directRes.json();
            if (directData && !directData.error && (directData.id || directData.student_number || directData.certificate_id)) {
                return directData;
            }
        }
    } catch (e) {}

    return null;
};

export const sendCertificateNameSms = async (payload: SendSmsPayload): Promise<any> => {
    const response = await fetch(`${QA_API_BASE_URL}/send-name-sms`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload)
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: `SMS sending failed. Status: ${response.status}` }));
        throw new Error(errorData.message || 'SMS sending failed');
    }
    return response.json();
};

export const generateAllCertificatesForBooking = async (bookingId: string): Promise<any> => {
    const response = await fetch(`${QA_API_BASE_URL}/booking-updates/generate-certificate`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ booking_id: bookingId })
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Bulk generation failed' }));
        throw new Error(errorData.message || 'Bulk generation failed');
    }
    return response.json();
};

export const getTcPayments = async (studentNumber: string): Promise<TcPaymentRecord[]> => {
    const response = await fetch(`${QA_API_BASE_URL}/tc-payments?student_number=${studentNumber}`);
    if (response.status === 404) return [];
    if (!response.ok) throw new Error('Failed to fetch payment records');
    return response.json();
};

export const submitSecondPayment = async (payload: FormData): Promise<any> => {
    const response = await fetch(`${QA_API_BASE_URL}/payment-portal-requests`, {
        method: 'POST',
        body: payload,
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: `Payment submission failed. Status: ${response.status}` }));
        throw new Error(errorData.message || 'Payment submission failed');
    }
    return response.json();
};

export const deleteConvocationPayment = async (registrationId: string, paymentId: string): Promise<void> => {
    const response = await fetch(`${QA_API_BASE_URL}/convocation-registrations/${registrationId}/payment/${paymentId}`, {
        method: 'DELETE',
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to delete payment record' }));
        throw new Error(errorData.message || 'Failed to delete payment record');
    }
};

export const deleteConvocationRegistration = async (registrationId: string | number): Promise<void> => {
    const response = await fetch(`${QA_API_BASE_URL}/convocation-registrations/${registrationId}/`, {
        method: 'DELETE',
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to delete convocation booking' }));
        throw new Error(errorData.error || errorData.message || 'Failed to delete convocation booking');
    }
};

export const getGeneratedCertificatesByBatch = async (courseCode: string): Promise<GeneratedCertificateBatchInfo[]> => {
    const response = await fetch(`${QA_API_BASE_URL}/certificate-print-status/course/${courseCode}`);
    if (response.status === 404) return [];
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to fetch generated certificates' }));
        throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }
    return response.json();
};

export const uploadConvocationStudentCsv = async (convocationId: string, file: File): Promise<any> => {
    const formData = new FormData();
    formData.append('convocation_id', convocationId);
    formData.append('file', file);

    const response = await fetch(`${QA_API_BASE_URL}/convocation-student-info/upload-csv/`, {
        method: 'POST',
        body: formData,
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to upload CSV' }));
        throw new Error(errorData.message || 'Failed to upload CSV');
    }
    return response.json();
};

export const getConvocationStudentCeremonyNumber = async (studentNumber: string, convocationId: string): Promise<string | null> => {
    try {
        const response = await fetch(`${QA_API_BASE_URL}/convocation-student-info/student/${studentNumber}/convocation/${convocationId}`);
        if (!response.ok) return null;
        const data = await response.json();
        return data.ceremony_number || null;
    } catch {
        return null;
    }
};

export const updateConvocationRefreshmentTokens = async (registrationId: string, tokens: number): Promise<any> => {
    const response = await fetch(`${QA_API_BASE_URL}/convocation-registrations/${registrationId}/update-refreshment-tokens/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshment_tokens: tokens }),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to update refreshment tokens' }));
        throw new Error(errorData.error || errorData.message || 'Failed to update refreshment tokens');
    }
    return response.json();
};

export const getConvocationMedalTypes = async (activeOnly: boolean = false): Promise<ConvocationMedalType[]> => {
    const url = activeOnly ? `${QA_API_BASE_URL}/convocation-medal-types?active_only=1` : `${QA_API_BASE_URL}/convocation-medal-types`;
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error('Failed to fetch convocation medal types');
    }
    return response.json();
};

export const createConvocationMedalType = async (data: Partial<ConvocationMedalType>): Promise<any> => {
    const response = await fetch(`${QA_API_BASE_URL}/convocation-medal-types`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to create medal type' }));
        throw new Error(errorData.error || errorData.message || 'Failed to create medal type');
    }
    return response.json();
};

export const updateConvocationMedalType = async (id: number | string, data: Partial<ConvocationMedalType>): Promise<any> => {
    const response = await fetch(`${QA_API_BASE_URL}/convocation-medal-types/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to update medal type' }));
        throw new Error(errorData.error || errorData.message || 'Failed to update medal type');
    }
    return response.json();
};

export const deleteConvocationMedalType = async (id: number | string): Promise<any> => {
    const response = await fetch(`${QA_API_BASE_URL}/convocation-medal-types/${id}`, {
        method: 'DELETE',
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to delete medal type' }));
        throw new Error(errorData.error || errorData.message || 'Failed to delete medal type');
    }
    return response.json();
};

export const updateConvocationMedal = async (registrationId: string | number, medalTypeId: number | string | null): Promise<any> => {
    const response = await fetch(`${QA_API_BASE_URL}/convocation-registrations/${registrationId}/update-medal/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ medal_type_id: medalTypeId }),
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to update medal' }));
        throw new Error(errorData.error || errorData.message || 'Failed to update medal');
    }
    return response.json();
};


export const getConvocationSlipDownloadUrl = (registrationId: string | number): string => {
    return `${QA_API_BASE_URL}/convocation-registrations/download-slip/${registrationId}/`;
};

/** forStudent: the server refuses the PDF while a finalized booking still has a balance due (admins pass false). */
export const downloadConvocationSlipPdf = async (registrationId: string | number, filename?: string, forStudent = false): Promise<void> => {
    const url = getConvocationSlipDownloadUrl(registrationId) + (forStudent ? '?for=student' : '');
    const response = await fetch(url);
    if (!response.ok) {
        const err = await response.json().catch(() => null);
        throw new Error(err?.message || 'Failed to generate Convocation Admission PDF.');
    }
    const blob = await response.blob();
    const blobUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename || `Convocation_Admission_${registrationId}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => window.URL.revokeObjectURL(blobUrl), 200);
};

export interface CertificateDuplicateClaim {
    type: 'booking' | 'order';
    reference: string;
    status: string | null;
    payment_status: string | null;
    created_at: string | null;
    /** Saved batch code(s) of this course on the booking/order; null when none saved */
    batch?: string | null;
}

export interface CertificateDuplicate {
    student_number: string;
    course_id: string;
    course_name: string;
    kind: 'booking_order' | 'order_order' | 'booking_booking';
    needs_action: boolean;
    claims: CertificateDuplicateClaim[];
}

/** Students whose certificate for one course is claimed by more than one booking/order. */
export const getCertificateDuplicates = async (): Promise<CertificateDuplicate[]> => {
    const response = await fetch(`${QA_API_BASE_URL}/certificate-orders/duplicates/`, { cache: 'no-store' });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to load certificate duplicates');
    }
    return data.data;
};
