import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readPinnedPages, togglePinnedPage } from './admin-pinned-pages';

describe('pinned pages', () => {
  let stored: Record<string, string>;

  beforeEach(() => {
    stored = {};
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => stored[key] ?? null,
      setItem: (key: string, value: string) => { stored[key] = value; },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('are kept in the order they were pinned, and a second toggle unpins', () => {
    togglePinnedPage('/b');
    expect(togglePinnedPage('/a')).toEqual(['/b', '/a']);
    expect(readPinnedPages()).toEqual(['/b', '/a']);
    expect(togglePinnedPage('/b')).toEqual(['/a']);
    expect(readPinnedPages()).toEqual(['/a']);
  });

  it('are empty when the stored value is broken', () => {
    stored.admin_pinned_pages = '{oops';
    expect(readPinnedPages()).toEqual([]);
    stored.admin_pinned_pages = '{}';
    expect(readPinnedPages()).toEqual([]);
  });
});
