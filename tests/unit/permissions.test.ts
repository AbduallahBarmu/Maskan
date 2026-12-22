import { describe, expect, it } from 'vitest';
import { can, decide } from '@/lib/permissions';
import type { Role } from '@/lib/account-rules';

const guest: Role[] = ['traveler'];
const host: Role[] = ['host'];
const both: Role[] = ['traveler', 'host'];
const admin: Role[] = ['admin'];

describe('who may open which page', () => {
  it('lets everyone browse the public pages', () => {
    for (const roles of [null, guest, host, both, admin]) {
      for (const path of [
        '/',
        '/search',
        '/listing/x',
        '/plans',
        '/plans/p',
        '/events/e',
        '/trust',
        '/guidelines',
        '/help',
        '/share/tsh-x',
      ]) {
        expect(decide(path, roles)).toEqual({ kind: 'allow' });
      }
    }
  });

  it('sends visitors to sign in from members-only pages', () => {
    for (const path of [
      '/messages',
      '/account',
      '/account/hosting',
      '/plans/new',
      '/report',
      '/account/reviews',
      '/account/privacy/export',
    ]) {
      expect(decide(path, null)).toEqual({ kind: 'signIn' });
    }
  });

  it('sends signed-in accounts from sign in and join to their home', () => {
    expect(decide('/sign-in', guest)).toEqual({ kind: 'redirect', to: '/' });
    expect(decide('/join', host)).toEqual({ kind: 'redirect', to: '/' });
    expect(decide('/sign-in', admin)).toEqual({ kind: 'redirect', to: '/admin' });
  });

  it('keeps hosting for hosts and booking for travelers', () => {
    expect(decide('/account/hosting', guest)).toEqual({ kind: 'redirect', to: '/no-access/host' });
    expect(decide('/account/hosting/calendar', host)).toEqual({ kind: 'allow' });
    expect(decide('/account/hosting', both)).toEqual({ kind: 'allow' });
    expect(decide('/listing/x/request', host)).toEqual({
      kind: 'redirect',
      to: '/no-access/traveler',
    });
    expect(decide('/account/stays', host)).toEqual({ kind: 'redirect', to: '/no-access/traveler' });
    expect(decide('/listing/x/request', guest)).toEqual({ kind: 'allow' });
    expect(decide('/listing/x/request', both)).toEqual({ kind: 'allow' });
  });

  it('lets every member post plans and events, and message', () => {
    for (const roles of [guest, host, both]) {
      for (const path of ['/plans/new', '/events/new', '/messages/t1', '/account']) {
        expect(decide(path, roles)).toEqual({ kind: 'allow' });
      }
    }
  });

  it('keeps the admin console for staff, and staff out of the member app', () => {
    for (const roles of [null, guest, host, both]) {
      expect(decide('/admin', roles)).toEqual({ kind: 'notFound' });
      expect(decide('/admin/users/member-layla', roles)).toEqual({ kind: 'notFound' });
    }
    expect(decide('/admin', admin)).toEqual({ kind: 'allow' });
    for (const path of [
      '/admin/audit',
      '/admin/rules',
      '/admin/requests',
      '/admin/staff',
      '/admin/search',
      '/admin/flagged',
      '/admin/flagged/chat/thread-selin',
    ]) {
      expect(decide(path, admin)).toEqual({ kind: 'allow' });
      expect(decide(path, ['moderator'])).toEqual({ kind: 'notFound' });
    }
    for (const path of ['/admin', '/admin/reports', '/admin/posts', '/admin/users/x/ban']) {
      expect(decide(path, ['moderator'])).toEqual({ kind: 'allow' });
    }
    expect(decide('/account', admin)).toEqual({ kind: 'redirect', to: '/admin' });
    expect(decide('/account/hosting', admin)).toEqual({ kind: 'redirect', to: '/admin' });
  });

  it('answers can() the same way', () => {
    expect(can(null, 'member')).toBe(false);
    expect(can(guest, 'host')).toBe(false);
    expect(can(both, 'host')).toBe(true);
    expect(can(admin, 'member')).toBe(false);
    expect(can(admin, 'staff')).toBe(true);
  });
});
