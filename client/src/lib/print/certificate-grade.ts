// Shared certificate / transcript grade logic for the single and bulk print pages.
// Moved unchanged from app/print/certificate/[id]/page.tsx so both pages decide
// eligibility, payment lock and grade the same way.

export interface EnrollmentMatchInput {
    batchCode?: string | null;
    certCourseCode?: string | null;
    parentCourseId?: string | number | null;
    courseName?: string | null;
}

// Pick the enrollment a certificate belongs to from studentEnrollments (keyed by batch code).
export const resolveEnrollment = (studentFullInfo: any, match: EnrollmentMatchInput): any | null => {
    if (!studentFullInfo?.studentEnrollments) return null;
    const enrollments = studentFullInfo.studentEnrollments;
    if (match.batchCode && enrollments[match.batchCode]) {
        return enrollments[match.batchCode];
    }
    if (match.certCourseCode && enrollments[match.certCourseCode]) {
        return enrollments[match.certCourseCode];
    }
    const values = Object.values(enrollments) as any[];
    const targetParentId = match.parentCourseId;
    const byParent = values.find(e =>
        (targetParentId && String(e.parent_course_id || '') === String(targetParentId)) ||
        (match.courseName && e.parent_course_name?.toLowerCase() === match.courseName.toLowerCase())
    );
    if (byParent) return byParent;
    return values[0] || null;
};

export interface GradeResult {
    finalGrade: string | null;
    gradeError: string | null;
    // true only when the document may be printed (eligible, not locked, has a result)
    printable: boolean;
}

// Exact same grade calculation logic as front-web (result-view)
export const gradeFromAverage = (avg: number): string => {
    if (avg >= 90) return "A+";
    if (avg >= 80) return "A";
    if (avg >= 75) return "A-";
    if (avg >= 70) return "B+";
    if (avg >= 65) return "B";
    if (avg >= 60) return "B-";
    if (avg >= 55) return "C+";
    if (avg >= 45) return "C";
    if (avg >= 40) return "C-";
    if (avg >= 35) return "D+";
    if (avg >= 30) return "D";
    return "E";
};

export const computeGrade = (
    studentFullInfo: any,
    matchedEnrollment: any | null,
    studentNumber: string,
    courseLabel: string,
): GradeResult => {
    if (!studentFullInfo) {
        return { finalGrade: null, gradeError: `Student (${studentNumber}) records could not be fetched.`, printable: false };
    }
    if (!matchedEnrollment) {
        return { finalGrade: null, gradeError: `No active enrollment found for student ${studentNumber} in course ${courseLabel || 'selected course'}.`, printable: false };
    }
    if (!matchedEnrollment.certificate_eligibility) {
        return { finalGrade: "Not Eligible", gradeError: `Student ${studentNumber} is NOT eligible for a certificate in ${matchedEnrollment.parent_course_name || matchedEnrollment.course_code}.`, printable: false };
    }
    if (matchedEnrollment.is_grade_locked) {
        const dueAmt = matchedEnrollment.studentBalance != null ? Number(matchedEnrollment.studentBalance).toLocaleString() : 'Due';
        return {
            finalGrade: "Payment Pending",
            gradeError: `Student ${studentNumber} has an outstanding balance of LKR ${dueAmt}. Complete payment to release certificate and grades.`,
            printable: false,
        };
    }
    // Workshops are participation only: no assignments, so no grade is needed to print.
    if (/workshop/i.test(matchedEnrollment.parent_course_name ?? '')) {
        return { finalGrade: '-', gradeError: null, printable: true };
    }
    const avg = parseFloat(matchedEnrollment.assignment_grades?.average_grade);
    if (isNaN(avg)) {
        return { finalGrade: "Result Not Submitted", gradeError: `No assignment results submitted for student ${studentNumber}.`, printable: false };
    }
    return { finalGrade: gradeFromAverage(avg), gradeError: null, printable: true };
};
