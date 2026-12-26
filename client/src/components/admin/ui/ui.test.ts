import { describe, it, expect } from 'vitest';
import { statusTone } from './status';
import { compareValues, filterRows, groupRows, pageBounds, sumRows } from './table-state';

describe('statusTone', () => {
  it('ignores case, spaces and underscores', () => {
    expect(statusTone(' Approved ')).toBe('success');
    expect(statusTone('in_progress')).toBe('info');
  });
  it('does not confuse a status with its opposite, or guess', () => {
    expect(statusTone('Not Approved')).toBe('warning');
    expect(statusTone('Not Paid')).toBe('danger');
    expect(statusTone('Something new')).toBe('neutral');
  });
});

describe('table state', () => {
  const rows = [{ n: 'Nimal Perera', s: 'Pending' }, { n: 'Kasun Perera', s: 'Approved' }];
  const status = (chosen?: string) => [{ chosen, value: (r: (typeof rows)[number]) => r.s }];

  it('matches every search word in any order, with filters', () => {
    expect(filterRows(rows, 'perera nim', (r) => r.n, status())).toEqual([rows[0]]);
    expect(filterRows(rows, 'perera', (r) => r.n, status('Approved'))).toEqual([rows[1]]);
    expect(filterRows(rows, '  ', (r) => r.n, status())).toEqual(rows);
  });
  it('sorts numbers as numbers and keeps empty values last both ways', () => {
    const sort = (descending: boolean) => ['PA10', null, 'PA9'].sort((a, b) => compareValues(a, b, descending));
    expect(sort(false)).toEqual(['PA9', 'PA10', null]);
    expect(sort(true)).toEqual(['PA10', 'PA9', null]);
    expect(compareValues(9, 10, false)).toBeLessThan(0);
    expect(compareValues(0, null, false)).toBeLessThan(0);
  });
  it('groups in label order with unlabelled rows last', () => {
    const groups = groupRows([{ c: 'B', n: 1 }, { c: null, n: 2 }, { c: 'A', n: 3 }, { c: 'B', n: 4 }], (r) => r.c);
    expect(groups.map((g) => [g.label, g.rows.map((r) => r.n)])).toEqual([['A', [3]], ['B', [1, 4]], ['None', [2]]]);
  });
  it('adds up numbers and number text, and skips the rest', () => {
    expect(sumRows([1, '2.5', null, 'x'], (v) => v)).toBe(3.5);
  });
  it('keeps the page inside the list', () => {
    expect(pageBounds(120, 3, 50)).toEqual({ page: 3, pageCount: 3, start: 100, end: 120 });
    expect(pageBounds(10, 3, 50)).toEqual({ page: 1, pageCount: 1, start: 0, end: 10 });
    expect(pageBounds(0, 1, 50)).toEqual({ page: 1, pageCount: 1, start: 0, end: 0 });
  });
});
