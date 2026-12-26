import { describe, it, expect } from 'vitest';
import type { Lead } from './actions/leads';
import { leadStage, leadToValues, leadUpdate, whatsAppUrl } from './leads';

const lead: Lead = {
  id: '1', full_name: 'Sample', student_number: 'PA1', email: null, phone_number: '0771234567', source: 'Call',
  student_type: 'Old', course_id: 'general', requirement_type: 'Certificate', course_completed: 1, status: 'Follow-up',
  assigned_to: null, notes: null, created_at: '', updated_at: '',
};

describe('leads', () => {
  it('keeps fields the form does not show when saving', () => {
    const update = leadUpdate(lead, { ...leadToValues(lead), full_name: ' New ', course_id: 'CPCC1' }, 'Enrolled');
    expect(update).toMatchObject({ student_type: 'Old', student_number: 'PA1', requirement_type: 'Certificate', course_completed: 1 });
    expect(update).toMatchObject({ full_name: 'New', course_id: 'CPCC1', status: 'Enrolled', email: null });
  });
  it('reads the old "general" course as no course', () => {
    expect(leadToValues(lead).course_id).toBe('');
  });
  it('maps old statuses and keeps unknown ones visible', () => {
    expect(leadStage('Closed').value).toBe('Lost');
    expect(leadStage('Payment Verified').label).toBe('Paid / pending LMS');
    expect(leadStage('Something')).toEqual({ value: 'Something', label: 'Something', tone: 'neutral' });
  });
  it('builds a WhatsApp link only for a usable number', () => {
    expect(whatsAppUrl('077 123-4567', 'Hi & bye')).toBe('https://wa.me/94771234567?text=Hi%20%26%20bye');
    expect(whatsAppUrl('123', 'Hi')).toBeNull();
    expect(whatsAppUrl(null, 'Hi')).toBeNull();
  });
});
