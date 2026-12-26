import { describe, it, expect } from 'vitest';
import { ADMIN_PAGES, USER_ACCESS_PATH } from './admin-pages';
import { ADMIN_APPS, findAdminLocation, subPageLabel, visibleApps } from './admin-apps';

const at = (path: string) => {
  const location = findAdminLocation(path);
  return location && [location.app.name, location.page.title, subPageLabel(path, location.page)];
};

describe('admin apps', () => {
  it('put every page in exactly one app', () => {
    const hrefs = ADMIN_APPS.flatMap((app) => app.pages.map((page) => page.href));
    expect([...hrefs].sort()).toEqual([...ADMIN_PAGES.map((page) => page.href), USER_ACCESS_PATH].sort());
  });

  it('hide pages and apps the user cannot open', () => {
    const apps = visibleApps((href) => href === '/admin/tickets/performance');
    expect(apps.map((app) => [app.name, app.pages.map((page) => page.title)])).toEqual([['Support', ['Staff Performance']]]);
  });

  it('find the app, page and sub page of a path', () => {
    expect(at('/admin/manage/payment-requests')).toEqual(['Finance', 'Payment Requests', null]);
    expect(at('/admin/manage/leads/create')).toEqual(['Support', 'Lead Management', 'New']);
    expect(at('/admin/manage/batches/edit/3')).toEqual(['Courses', 'Manage Batches', 'Edit']);
    expect(at('/admin/tickets/12')).toEqual(['Support', 'Tickets', 'Details']);
    expect(at('/admin/manage/management-commissions')).toEqual(['Finance', 'Commissions Management', null]);
    expect(at(USER_ACCESS_PATH)).toEqual(['System', 'User Access', null]);
    expect(at('/admin/dashboard')).toBeNull();
  });
});
