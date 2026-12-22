import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { Avatar } from '@/components/Avatar';
import { Pattern } from '@/components/Pattern';
import { AdminNav, type NavKey } from '@/features/admin/AdminNav';
import { shiftTime } from '@/features/admin/shift-time';
import type { StaffAction } from '@/lib/role-permissions';
import { signOutAction } from '@/server/actions/auth';
import { getQueueCounts, getStaffViewer, may, powersOf } from '@/server/services/admin/core';
import { getDuty } from '@/server/services/admin/staff';

/** The permissions that open each part; any one is enough. My work is for everyone. */
const OPENS: Record<Exclude<NavKey, 'overview'>, StaffAction[]> = {
  reports: ['reports', 'appeals'],
  verifications: ['idChecks'],
  listings: ['listings'],
  posts: ['posts'],
  users: ['members'],
  bookings: ['bookings'],
  requests: ['answerRequests'],
  flagged: ['readChat'],
  announcements: ['announce'],
  audit: ['auditLog'],
  rules: ['rules'],
  staff: ['staff'],
  roles: ['permissions'],
};

/** Sidebar with live queue counts, and who is on duty. Reads the session. */
async function Side() {
  const t = await getTranslations('admin');
  const { staff } = await getStaffViewer();
  const [c, duty, can] = await Promise.all([
    getQueueCounts(),
    getDuty(staff.id, new Date()),
    powersOf(staff),
  ]);
  const open = (Object.keys(OPENS) as Array<keyof typeof OPENS>).filter((k) => OPENS[k].some(can));
  return (
    <>
      <AdminNav
        open={['overview', ...open]}
        counts={{
          reports: {
            n: (can('reports') ? c.openReports : 0) + (can('appeals') ? c.appeals : 0),
            urgent: can('reports') && c.urgentReports > 0,
          },
          verifications: { n: c.idChecks },
          listings: { n: c.listings },
          bookings: { n: c.disputes },
          posts: { n: c.events + c.plans },
          flagged: { n: c.flagged },
          requests: { n: c.requests },
        }}
      />
      <div className="side-me">
        <Avatar name={staff.name} size="sm" />
        <div>
          <b>{staff.name}</b>
          {t('shell.onDuty', { role: t(`roles.${staff.role}`), duty: duty.until ? 'on' : 'off' })}
          <form action={signOutAction}>
            <button type="submit" className="link">
              {t('shell.signOut')}
            </button>
          </form>
        </div>
      </div>
    </>
  );
}

/** Which console this is, under the name: Moderator or Admin. */
async function Role() {
  const t = await getTranslations('admin.roles');
  const { staff } = await getStaffViewer();
  return <small>{t(staff.role)}</small>;
}

/** Admins only: a moderator works from her queues. */
async function Search() {
  const { staff } = await getStaffViewer();
  if (!(await may(staff, 'search'))) return <span />;
  const t = await getTranslations('admin.shell');
  return (
    <form className="fld" action="/admin/search" role="search">
      <label htmlFor="admin-q">{t('search')}</label>
      <input id="admin-q" name="q" type="search" placeholder={t('searchHint')} />
    </form>
  );
}

async function Duty() {
  const t = await getTranslations('admin.shell');
  const { staff } = await getStaffViewer();
  const now = new Date();
  const { until, next } = await getDuty(staff.id, now);
  if (until) return <span className="duty">{t('dutyUntil', { time: shiftTime(until, now) })}</span>;
  return (
    <span className="duty off">
      {next ? t('nextShift', { time: shiftTime(next, now) }) : t('noShift')}
    </span>
  );
}

/**
 * The admin console's frame (Stage 1.8, the design's admin board): a dark sidebar with
 * the queues, a search for admins, who is on duty and a way back to the member site.
 */
export default async function AdminLayout({ children }: LayoutProps<'/admin'>) {
  const t = await getTranslations('admin');
  return (
    <div className="adm">
      <nav className="side" aria-label={t('shell.nav')}>
        <Pattern tone="gold" />
        <Link className="brand" href="/admin">
          <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
            <path fill="currentColor" d="M21 4.5a12 12 0 1 0 6.5 20.3A10 10 0 1 1 21 4.5z" />
            <path
              fill="currentColor"
              d="M24 9l1 2.3 2.4.2-1.8 1.6.6 2.4-2.2-1.3-2.1 1.3.5-2.4-1.8-1.6 2.4-.2z"
            />
          </svg>
          <div>
            Maskan
            <Suspense fallback={<small>&nbsp;</small>}>
              <Role />
            </Suspense>
          </div>
        </Link>
        <Suspense fallback={null}>
          <Side />
        </Suspense>
      </nav>
      <main className="adm-main" id="main">
        <div className="atop">
          <Suspense fallback={<span />}>
            <Search />
          </Suspense>
          <div className="row" style={{ gap: 16 }}>
            <Suspense fallback={null}>
              <Duty />
            </Suspense>
            <Link className="btn btn-line btn-sm" href="/">
              {t('shell.openMaskan')}
            </Link>
            {/* The sidebar's footer, with Sign out, is hidden on phones. */}
            <form action={signOutAction} className="atop-out">
              <button type="submit" className="btn btn-ghost btn-sm">
                {t('shell.signOut')}
              </button>
            </form>
          </div>
        </div>
        {children}
      </main>
    </div>
  );
}
