// Certificate / transcript template loading, shared by the single and bulk print pages.
// Moved unchanged from app/print/certificate/[id]/page.tsx (falls back to a default design).
import { getCertificateTemplate } from '@/lib/actions/certificates';

export const DEFAULT_TRANSCRIPT_ELEMENTS = [
    { id: '1', type: 'title', content: 'ACADEMIC TRANSCRIPT', x: 50, y: 7, fontSize: 22, fontWeight: 'bold', color: '#000000', align: 'center', fontFamily: 'Inter' },
    { id: '2', type: 'course_name', content: '{{COURSE_NAME}}', x: 50, y: 12, fontSize: 16, fontWeight: 'bold', color: '#000000', align: 'center', fontFamily: 'Inter' },
    { id: 'd1', type: 'divider', content: '', x: 50, y: 16, width: 90, strokeWidth: 1, color: '#000000', fontSize: 12, fontWeight: 'normal', align: 'center' },
    { id: '3', type: 'paragraph', content: 'This is to certify that {{STUDENT_NAME}} has successfully completed the Certificate Course in Pharmaceuticals conducted by Ceylon Pharma College.', x: 50, y: 22, fontSize: 12, fontWeight: 'normal', color: '#1E293B', align: 'center', width: 90, fontFamily: 'Inter' },
    { id: '4', type: 'sentence', content: '{{MODULE_LIST}}', x: 50, y: 40, fontSize: 11, fontWeight: 'normal', color: '#0F172A', align: 'left', width: 90, fontFamily: 'Inter' },
    { id: '5', type: 'info_block', content: 'Candidate Name: {{STUDENT_NAME}}\nDuration: {{DURATION}}\nCompleted Date: {{COMPLETED_DATE}}\nStudent Number: {{STUDENT_ID}}\nCertificate Number: {{CERTIFICATE_ID}}', x: 24, y: 66, fontSize: 11, fontWeight: 'normal', color: '#000000', align: 'left', fontFamily: 'Inter' },
    { id: '6', type: 'sentence', content: 'Grade: {{GRADE}}', x: 14, y: 80, fontSize: 20, fontWeight: 'bold', color: '#000000', align: 'left', fontFamily: 'Inter' },
    { id: '7', type: 'image', content: 'https://content-provider.pharmacollege.lk/certificates/sample-signature.png', x: 80, y: 66, fontSize: 16, fontWeight: 'normal', color: '#000000', align: 'center', width: 22 },
    { id: '8', type: 'company_br', content: 'Dilip Fonseka,\nCourse Director', x: 80, y: 74, fontSize: 11, fontWeight: 'bold', color: '#000000', align: 'center', fontFamily: 'Inter' },
    { id: '9', type: 'qr_code', content: '{{QR_CODE}}', x: 85, y: 84, fontSize: 14, fontWeight: 'normal', color: '#000000', align: 'right', fontFamily: 'Inter' },
    { id: 'd2', type: 'divider', content: '', x: 50, y: 89, width: 90, strokeWidth: 1, color: '#000000', fontSize: 12, fontWeight: 'normal', align: 'center' },
    { id: 'gs1', type: 'grading_scale', content: 'Grading Scale', x: 24, y: 94, fontSize: 10, fontWeight: 'normal', color: '#000000', align: 'left', width: 45, fontFamily: 'Inter' },
    { id: '10', type: 'sentence', content: '{{TRANSCRIPT_REF_ID}}', x: 74, y: 97, fontSize: 8, fontWeight: 'normal', color: '#64748B', align: 'right', fontFamily: 'Inter' },
];

export const DEFAULT_CERTIFICATE_ELEMENTS = [
    { id: '1', type: 'title', content: 'CERTIFICATE OF COMPLETION', x: 50, y: 18, fontSize: 24, fontWeight: 'bold', color: '#0F172A', align: 'center', fontFamily: 'Inter' },
    { id: '2', type: 'paragraph', content: 'This is to certify that', x: 50, y: 26, fontSize: 14, fontWeight: 'normal', color: '#475569', align: 'center', fontFamily: 'Inter' },
    { id: '3', type: 'student_name', content: '{{STUDENT_NAME}}', x: 50, y: 38, fontSize: 32, fontWeight: 'bold', color: '#1E293B', align: 'center', fontFamily: 'Inter' },
    { id: '4', type: 'sentence', content: 'has successfully completed the prescribed course of study in', x: 50, y: 48, fontSize: 13, fontWeight: 'normal', color: '#475569', align: 'center', fontFamily: 'Inter' },
    { id: '5', type: 'course_name', content: '{{COURSE_NAME}}', x: 50, y: 56, fontSize: 20, fontWeight: 'semibold', color: '#0F172A', align: 'center', fontFamily: 'Inter' },
    { id: '6', type: 'info_block', content: 'Certificate ID: {{CERTIFICATE_ID}}\nIssued Date: {{ISSUED_DATE}}\nStudent Number: {{STUDENT_ID}}', x: 22, y: 84, fontSize: 11, fontWeight: 'normal', color: '#64748B', align: 'left', fontFamily: 'Inter' },
    { id: '7', type: 'company_br', content: 'Ceylon Pharma College (Pvt) Ltd', x: 82, y: 84, fontSize: 11, fontWeight: 'semibold', color: '#64748B', align: 'right', fontFamily: 'Inter' },
    { id: '8', type: 'qr_code', content: '{{QR_CODE}}', x: 8, y: 82, fontSize: 14, fontWeight: 'normal', color: '#000000', align: 'left', fontFamily: 'Inter' },
];

export const fetchPrintTemplate = async (courseCode: string, docType: string): Promise<any> => {
        try {
            const res = await getCertificateTemplate(courseCode, docType);
            if (res?.success && res?.template) {
                return res;
            }
        } catch (e) {}

        if (docType === 'Transcript') {
            return {
                success: true,
                template: {
                    template_id: 1,
                    template_name: 'Academic Transcript',
                    left_margin: 0,
                    top_to_name: 0,
                    left_to_date: 0,
                    top_to_date: 0,
                    left_to_qr: 0,
                    top_to_qr: 0,
                    qr_width: 14,
                    is_active: 1,
                    back_image: '',
                    course_code: courseCode,
                    orientation: 'Portrait',
                    template_json: JSON.stringify({
                        pageSize: 'A4',
                        orientation: 'Portrait',
                        elements: DEFAULT_TRANSCRIPT_ELEMENTS
                    })
                }
            };
        }

        return {
            success: true,
            template: {
                template_id: 1,
                template_name: 'Default Certificate',
                left_margin: 0,
                top_to_name: 304,
                left_to_date: 22,
                top_to_date: 672,
                left_to_qr: 8,
                top_to_qr: 656,
                qr_width: 14,
                is_active: 1,
                back_image: '',
                course_code: courseCode,
                orientation: 'Landscape',
                template_json: JSON.stringify({
                    pageSize: 'A4',
                    orientation: 'Landscape',
                    elements: DEFAULT_CERTIFICATE_ELEMENTS
                })
            }
        };
};

// Batch completion date (course.completion_date, "YYYY-MM-DD") as printed for {{COMPLETED_DATE}},
// e.g. "December 20, 2026". Empty when not set, so the certificate falls back to its issue date.
export const formatCompletionDate = (value?: string | null): string => {
    const m = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return '';
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const month = months[Number(m[2]) - 1];
    return month ? `${month} ${Number(m[3])}, ${m[1]}` : '';
};
