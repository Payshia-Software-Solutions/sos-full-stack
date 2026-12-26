import { describe, it, expect } from 'vitest';
import { ADMIN_APPS } from './admin-apps';
import { markMatches, searchPages } from './admin-page-search';

const pages = ADMIN_APPS.flatMap((app) => app.pages.map((page) => ({ ...page, app: app.name })));
const titles = (query: string) => searchPages(pages, query).map((p) => p.title);

describe('searchPages', () => {
  it('puts title matches first and accepts plurals', () => {
    expect(titles('payments').slice(0, 3)).toEqual(['Payment Requests', 'Payment Updates', 'Payment History']);
    expect(titles('kyc')).toEqual(['Document Verification (KYC)']);
    expect(titles('tickets')[0]).toBe('Tickets');
  });

  it('finds every page by its own title, as the first result', () => {
    expect(pages.filter((p) => titles(p.title)[0] !== p.title).map((p) => p.title)).toEqual([]);
  });

  it('needs every word, in any order, and looks at the app and description', () => {
    expect(titles('orders certificate')[0]).toBe('Certificate Orders');
    expect(titles('finance')).toContain('Commissions Management');
    expect(titles('birth certificates')).toContain('Document Verification (KYC)');
    expect(titles('payment zebra')).toEqual([]);
  });

  it('ignores punctuation and forgives a missing letter', () => {
    expect(titles('dpad')[0]).toBe('D-Pad');
    expect(titles('paymnt')).toContain('Payment Requests');
    expect(titles('qzx')).toEqual([]);
    expect(titles(' ( ')).toEqual([]);
  });
});

describe('markMatches', () => {
  it('marks the start of matching words and keeps the whole title', () => {
    expect(markMatches('Payment Requests', 'req')).toEqual([
      { text: 'Payment ', match: false }, { text: 'Req', match: true }, { text: 'uests', match: false },
    ]);
    expect(markMatches('Document Verification (KYC)', 'kyc').map((p) => p.text).join('')).toBe('Document Verification (KYC)');
    expect(markMatches('Tickets', '')).toEqual([{ text: 'Tickets', match: false }]);
  });
});
