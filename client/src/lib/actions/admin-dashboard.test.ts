import { describe, it, expect } from 'vitest';
import { percentChange } from './admin-dashboard';

describe('percentChange', () => {
  it('rounds the change and handles a missing baseline', () => {
    expect(percentChange(3007419, 1667500)).toBe(80);
    expect(percentChange(50, 100)).toBe(-50);
    expect(percentChange(100, 0)).toBeNull();
  });
});
