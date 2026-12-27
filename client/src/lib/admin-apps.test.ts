import { describe, it, expect } from 'vitest';
import { ADMIN_PAGES, MANAGER_PATHS, STAFF_ACTIVITY_PATH, USER_ACCESS_PATH } from './admin-pages';
import { ADMIN_APPS, findAdminLocation, subPageLabel, visibleApps, appHref, findOpenApp, listedApps } from './admin-apps';

const at = (path: string) => {
  const location = findAdminLocation(path);
  return location && [location.app.name, location.page.title, subPageLabel(path, location.page)];
};

describe('admin apps', () => {
  it('put every page in exactly one app', () => {
    const hrefs = ADMIN_APPS.flatMap((app) => app.pages.map((page) => page.href));
    expect([...hrefs].sort()).toEqual([...ADMIN_PAGES.map((page) => page.href), ...MANAGER_PATHS].sort());
  });

  it('hide pages and apps the user cannot open', () => {
    const apps = visibleApps((href) => href === '/admin/tickets/performance');
    expect(apps.map((app) => [app.name, app.pages.map((page) => page.title)])).toEqual([['Support', ['Staff Performance']]]);
  });

  it('leave the AI Assistant out of the lists, but keep its page', () => {
    expect(listedApps(ADMIN_APPS).map((app) => app.name)).not.toContain('AI Assistant');
    expect(at('/admin/ai-assistant')).toEqual(['AI Assistant', 'AI Assistant', null]);
  });

  it('find the app, page and sub page of a path', () => {
    expect(at('/admin/manage/payment-requests')).toEqual(['Finance', 'Payment Requests', null]);
    expect(at('/admin/manage/leads/create')).toEqual(['Support', 'Lead Management', 'New']);
    expect(at('/admin/manage/batches/edit/3')).toEqual(['Courses', 'Manage Batches', 'Edit']);
    expect(at('/admin/tickets/12')).toEqual(['Support', 'Tickets', 'Details']);
    expect(at('/admin/manage/management-commissions')).toEqual(['Finance', 'Commissions Management', null]);
    expect(at(USER_ACCESS_PATH)).toEqual(['System', 'User Access', null]);
    expect(at(STAFF_ACTIVITY_PATH)).toEqual(['System', 'Staff Activity', null]);
    expect(at(`${STAFF_ACTIVITY_PATH}/5`)).toEqual(['System', 'Staff Activity', 'Details']);
    expect(at('/admin/dashboard')).toBeNull();
  });
});

describe('opening an app', () => {
  it('lists its pages on the Apps page, and the link finds the same app again', () => {
    for (const app of ADMIN_APPS) {
      if (app.pages.length === 1) continue;
      const [path, param] = appHref(app).split('?app=');
      expect(findOpenApp(ADMIN_APPS, path, param)).toBe(app);
    }
    expect(findOpenApp(ADMIN_APPS, '/admin/manage', null)).toBeUndefined();
    expect(findOpenApp(ADMIN_APPS, '/admin/tickets', 'support')).toBeUndefined();
  });

  it('goes straight to the page when the user has only one in the app', () => {
    const support = ADMIN_APPS.find((app) => app.name === 'Support')!;
    expect(appHref({ ...support, pages: support.pages.slice(1, 2) })).toBe('/admin/tickets/categories');
  });
});
