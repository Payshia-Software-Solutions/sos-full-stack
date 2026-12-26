import { beforeEach, describe, expect, it, vi } from 'vitest';
import { expectedSeconds, loadPercent, loadStartedAt, timeLeftText, timeLoad } from './load-time';

describe('load time', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    return () => { vi.useRealTimers(); vi.unstubAllGlobals(); };
  });

  it('moves evenly to 90 and never reaches 100', () => {
    expect(loadPercent(0, 20)).toBe(0);
    expect(loadPercent(10, 20)).toBe(45);
    expect(loadPercent(20, 20)).toBe(90);
    expect(loadPercent(20.1, 20)).toBeGreaterThan(90);
    expect(loadPercent(60, 20)).toBeLessThan(99);
    expect(loadPercent(-5, 20)).toBe(0);
  });

  it('says how much time is left', () => {
    expect(timeLeftText(5, 20)).toBe('About 15 seconds left');
    expect(timeLeftText(19.5, 20)).toBe('About 1 second left');
    expect(timeLeftText(21, 20)).toBe('Almost done');
    expect(timeLeftText(31, 20)).toMatch(/longer than the last time/);
  });

  it('saves the time of a request that worked, not of one that failed', async () => {
    expect(expectedSeconds('a')).toBe(30);
    const load = timeLoad('a', () => new Promise<string>((resolve) => setTimeout(() => resolve('ok'), 12_000)));
    await vi.advanceTimersByTimeAsync(5_000);
    expect(loadStartedAt('a')).toBe(1_000_000);
    await vi.advanceTimersByTimeAsync(7_000);
    expect(await load).toBe('ok');
    expect(expectedSeconds('a')).toBe(12);
    expect(loadStartedAt('a')).toBe(Date.now());

    await expect(timeLoad('a', async () => { throw new Error('no'); })).rejects.toThrow('no');
    expect(expectedSeconds('a')).toBe(12);
  });
});
