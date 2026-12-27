import { describe, expect, it } from 'vitest';
import { computeGrade } from './certificate-grade';

const info = { studentInfo: {} };
const workshop = { parent_course_name: 'Workshop in Pharmacy Practice', course_code: 'CPCC30', certificate_eligibility: true };
const course = { ...workshop, parent_course_name: 'Certificate Course in Pharmacy Practice', course_code: 'CPCC29' };

describe('computeGrade', () => {
    it('prints an eligible workshop student without a result', () => {
        expect(computeGrade(info, workshop, 'PA1', 'CPCC30')).toEqual({ finalGrade: '-', gradeError: null, printable: true });
    });

    it('still blocks a workshop student who is not eligible', () => {
        expect(computeGrade(info, { ...workshop, certificate_eligibility: false }, 'PA1', 'CPCC30').printable).toBe(false);
    });

    it('still blocks a workshop student with an outstanding balance', () => {
        expect(computeGrade(info, { ...workshop, is_grade_locked: true, studentBalance: 500 }, 'PA1', 'CPCC30').printable).toBe(false);
    });

    it('still needs a result for a graded course', () => {
        expect(computeGrade(info, course, 'PA1', 'CPCC29')).toMatchObject({ finalGrade: 'Result Not Submitted', printable: false });
        expect(computeGrade(info, { ...course, assignment_grades: { average_grade: '82' } }, 'PA1', 'CPCC29')).toMatchObject({ finalGrade: 'A', printable: true });
    });
});
