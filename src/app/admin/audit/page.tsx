import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { AdminHead, TablePager } from '@/features/admin/ui';
import { pageHref, pageOf } from '@/lib/paging';
import {
  getAuditLog,
  getStaffList,
  getStaffNames,
  requireStaff,
} from '@/server/services/admin/core';
import type { AuditAction } from '@/types/admin';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.audit');
  return { title: t('title') };
}

const actions: AuditAction[] = [
  'openedChat',
  'lookedAtId',
  'hold',
  'ban',
  'toSupervisor',
  'answeredRequest',
  'approvedListing',
  'approvedId',
  'rules',
];

/** Every staff action, newest first. No one can edit or delete an entry. */
async function AuditLogContent({ searchParams }: PageProps<'/admin/audit'>) {
  await connection();
  await requireStaff('auditLog');
  const t = await getTranslations('admin.audit');
  const p = await searchParams;
  const [staffList, staffName] = await Promise.all([getStaffList(), getStaffNames()]);
  const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
  const days = Number(p.days) || undefined;
  const filter = {
    staffId: str(p.staff),
    action: actions.includes(p.action as AuditAction) ? (p.action as AuditAction) : undefined,
    days: days && [1, 7, 30].includes(days) ? days : undefined,
    about: str(p.about),
  };
  const page = pageOf(await getAuditLog(filter, new Date()), p.page);
  const href = (n: number) =>
    pageHref(
      '/admin/audit',
      {
        staff: filter.staffId,
        action: filter.action,
        days: filter.days?.toString(),
        about: filter.about,
      },
      n,
    );
  const when = (iso: string) =>
    new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/Istanbul',
    }).format(new Date(iso));

  return (
    <>
      <AdminHead eyebrow={t('eyebrow')} title={t('title')} />
      <form
        className="row"
        style={{ gap: 12, alignItems: 'end' }}
        role="search"
        aria-label={t('filters')}
      >
        <div className="fld">
          <label htmlFor="audit-staff">{t('staff')}</label>
          <select id="audit-staff" name="staff" defaultValue={str(p.staff) ?? ''}>
            <option value="">{t('anyone')}</option>
            {staffList.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="fld">
          <label htmlFor="audit-action">{t('action')}</label>
          <select id="audit-action" name="action" defaultValue={str(p.action) ?? ''}>
            <option value="">{t('any')}</option>
            {actions.map((a) => (
              <option key={a} value={a}>
                {t(`actions.${a}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="fld">
          <label htmlFor="audit-days">{t('when')}</label>
          <select id="audit-days" name="days" defaultValue={days ? String(days) : ''}>
            <option value="">{t('always')}</option>
            <option value="1">{t('today')}</option>
            <option value="7">{t('last7')}</option>
            <option value="30">{t('last30')}</option>
          </select>
        </div>
        <div className="fld">
          <label htmlFor="audit-about">{t('about')}</label>
          <input id="audit-about" name="about" defaultValue={str(p.about)} />
        </div>
        <button type="submit" className="btn btn-line">
          {t('apply')}
        </button>
      </form>
      <section className="card" aria-label={t('title')}>
        {page.total === 0 ? (
          <p className="muted">{t('empty')}</p>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th scope="col">{t('col.time')}</th>
                <th scope="col">{t('col.staff')}</th>
                <th scope="col">{t('col.action')}</th>
                <th scope="col">{t('col.about')}</th>
                <th scope="col">{t('col.reason')}</th>
              </tr>
            </thead>
            <tbody>
              {page.rows.map((e) => (
                <tr key={e.id}>
                  <td data-l={t('col.time')}>{when(e.at)}</td>
                  <td data-l={t('col.staff')}>{staffName(e.staffId)}</td>
                  <td data-l={t('col.action')}>{t(`actions.${e.action}`)}</td>
                  <td data-l={t('col.about')}>{e.about}</td>
                  <td data-l={t('col.reason')}>{e.reason ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {page.total > 0 && <TablePager name={t('title')} page={page} href={href} />}
        <p className="hint">{t('locked')}</p>
      </section>
    </>
  );
}

export default function AuditLog(props: PageProps<'/admin/audit'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AuditLogContent {...props} />
    </Suspense>
  );
}
