import { describe, it, expect } from 'vitest';
import { medalReportCsv } from './convocation-medals';

describe('medalReportCsv', () => {
  it('writes header, quotes values and formats result', () => {
    const csv = medalReportCsv([{ reference_number: '2302', ceremony_number: null, student_number: 'PA32429',
      name_on_certificate: 'S.M. "Michelle" Ravihari', session: '2', parent_course_name: 'Certificate Course in Pharmacy Practice',
      course_code: 'CPCC31', batch_name: 'Batch 21', result: 50.25, medal_name: 'Bronze', source: 'auto' }]);
    const [header, row] = csv.split('\n');
    expect(header).toBe('Ref #,Ceremony #,Student ID,Name on Certificate,Session,Course,Batch Code,Batch Name,Result (%),Medal,Source');
    expect(row).toBe('"2302","","PA32429","S.M. ""Michelle"" Ravihari","2","Certificate Course in Pharmacy Practice","CPCC31","Batch 21","50.25","Bronze","auto"');
  });
});
