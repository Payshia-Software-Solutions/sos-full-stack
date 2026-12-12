import { describe, it, expect } from 'vitest';
import { medalSourceMark, batchHasOverride } from './medal-source';

describe('medalSourceMark', () => {
  it('marks auto and override medals, leaves manual unmarked', () => {
    expect(medalSourceMark('auto')).toBe('A');
    expect(medalSourceMark('override')).toBe('edited');
    expect(medalSourceMark('manual')).toBe('');
    expect(medalSourceMark(undefined)).toBe('');
  });
});

describe('batchHasOverride', () => {
  it('is true only when the batch has an override medal', () => {
    const medals = [
      { course_id: '1', course_code: 'CPCC31', medal_type_id: 2, source: 'override' as const },
      { course_id: '1', course_code: 'CPCC36', medal_type_id: 3, source: 'auto' as const },
    ];
    expect(batchHasOverride(medals, 'CPCC31')).toBe(true);
    expect(batchHasOverride(medals, 'CPCC36')).toBe(false);
    expect(batchHasOverride(undefined, 'CPCC31')).toBe(false);
  });

  it('is true for a batch whose medals were all removed by hand (listed in override_batches)', () => {
    expect(batchHasOverride([], 'CPCC36', ['CPCC36'])).toBe(true);
    expect(batchHasOverride([], 'CPCC31', ['CPCC36'])).toBe(false);
  });
});
