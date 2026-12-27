import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { ADMIN_PAGES, MANAGER_PATHS, OPEN_PATHS, canOpenAdminPath, findAdminPage, findManagerPath } from './admin-pages';

const appDir = path.resolve(__dirname, '../app');
const routes = (fs.readdirSync(path.join(appDir, 'admin'), { recursive: true }) as string[])
  .filter((file) => path.basename(file) === 'page.tsx')
  .map((file) => `/admin/${path.dirname(file).split(path.sep).join('/')}`);

const limited = (...pages: string[]) => ({ pages, can_manage: false });

describe('admin page list', () => {
  it('covers every page under app/admin', () => {
    expect(routes.length).toBeGreaterThan(100);
    expect(routes.filter((r) => !findManagerPath(r) && !OPEN_PATHS.includes(r) && !findAdminPage(r))).toEqual([]);
  });

  it('lists only pages that exist, once each', () => {
    const hrefs = ADMIN_PAGES.map((p) => p.href);
    expect(hrefs.filter((h) => !routes.includes(h))).toEqual([]);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});

describe('canOpenAdminPath', () => {
  it('opens a page and everything below it', () => {
    const access = limited('/admin/tickets', '/admin/manage/bnf');
    expect(canOpenAdminPath(access, '/admin/tickets?status=Open')).toBe(true);
    expect(canOpenAdminPath(access, '/admin/tickets/12')).toBe(true);
    expect(canOpenAdminPath(access, '/admin/tickets/')).toBe(true);
    expect(canOpenAdminPath(access, '/admin/manage/books/3/chapters/1')).toBe(true);
  });

  it('keeps separately listed pages and similar names closed', () => {
    expect(canOpenAdminPath(limited('/admin/tickets'), '/admin/tickets/performance')).toBe(false);
    expect(canOpenAdminPath(limited('/admin/manage/convocation'), '/admin/manage/convocation-medals')).toBe(false);
    expect(canOpenAdminPath(limited('/admin/tickets'), '/admin/not-listed')).toBe(false);
  });

  it('opens menus to everyone and User Access and Staff Activity only to managers', () => {
    expect(canOpenAdminPath(limited(), '/admin/dashboard')).toBe(true);
    expect(canOpenAdminPath(limited(), '/admin/manage')).toBe(true);
    for (const path of [...MANAGER_PATHS, `${MANAGER_PATHS[1]}/5`]) {
      expect(canOpenAdminPath({ pages: null, can_manage: false }, path)).toBe(false);
      expect(canOpenAdminPath({ pages: null, can_manage: true }, path)).toBe(true);
    }
  });

  it('opens everything for full access and nothing while access is unknown', () => {
    expect(canOpenAdminPath({ pages: null, can_manage: false }, '/admin/tickets')).toBe(true);
    expect(canOpenAdminPath(undefined, '/admin/tickets')).toBe(false);
  });
});
