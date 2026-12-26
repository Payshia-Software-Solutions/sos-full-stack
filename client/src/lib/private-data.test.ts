import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { deletePrivateData } from './private-data';

const storage = (items: Record<string, string>) => {
  const store = { ...items } as Record<string, string>;
  Object.defineProperty(store, 'removeItem', { value: (key: string) => { delete store[key]; } });
  return store;
};
afterEach(() => vi.unstubAllGlobals());

describe('deletePrivateData', () => {
  it('deletes what names a student, and all saved copies but the offline page', async () => {
    const local = storage({ 'sos-bulk-print:1': '{}', ticketListFilters: '{}', theme: 'dark' });
    const session = storage({ 'recent-students': '[]' });
    const saved = new Set(['student-support-hub-v2', 'sos-offline-v1']);
    vi.stubGlobal('localStorage', local);
    vi.stubGlobal('sessionStorage', session);
    vi.stubGlobal('caches', { keys: async () => [...saved], delete: async (name: string) => saved.delete(name) });
    await deletePrivateData();
    expect(Object.keys(local)).toEqual(['theme']);
    expect(Object.keys(session)).toEqual([]);
    expect([...saved]).toEqual(['sos-offline-v1']);
  });
});

describe('public/sw.js', () => {
  const file = readFileSync('public/sw.js', 'utf8');
  it('uses the cache that is not deleted', () => expect(file).toContain("OFFLINE_CACHE = 'sos-offline-v1'"));
  it('answers only when a page opens, and saves no answer', () => {
    expect(file).toContain("event.request.mode !== 'navigate'");
    expect(file).not.toMatch(/\.put\(/);
  });
});
