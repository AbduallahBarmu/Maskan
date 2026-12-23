import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { AdminHead, FilterBar, TablePager } from '@/features/admin/ui';
import { auditFilter } from '@/features/admin/audit-filter';
import { AUDIT_GROUPS, auditHref, type AuditGroup } from '@/lib/audit';
import { pageHref, pageOf } from '@/lib/paging';
import {
  getAuditLog,
  getEveryStaff,
  getStaffNames,
  requireStaff,
} from '@/server/services/admin/core';
import type { AuditAction } from '@/types/admin';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.audit');
  return { title: t('title') };
}

/** Every staff action, newest first. No one can edit or delete an entry. */
async function AuditLogContent({ searchParams }: PageProps<'/admin/audit'>) {
  await connection();
  const { can } = await requireStaff('auditLog');
  const t = await getTranslations('admin.audit');
  const p = await searchParams;
  const [staffList, staffName] = await Promise.all([getEveryStaff(), getStaffNames()]);
  const filter = auditFilter(p);
  const page = pageOf(await getAuditLog(filter), p.page);
  const chosen = {
    staff: filter.staffId,
    action: filter.action,
    from: filter.from,
    to: filter.to,
    about: filter.about,
  };
  const href = (n: number) => pageHref('/admin/audit', chosen, n);
  const groups = Object.entries(AUDIT_GROUPS) as Array<[AuditGroup, readonly AuditAction[]]>;
  const when = (iso: string) =>
    new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/Istanbul',
    }).format(new Date(iso));

  return (
    <>
      <AdminHead eyebrow={t('eyebrow')} title={t('title')} />
      <FilterBar
        label={t('filters')}
        action="/admin/audit"
        active={Object.values(chosen).some(Boolean)}
      >
        <div className="fld">
          <label htmlFor="audit-staff">{t('staff')}</label>
          <select id="audit-staff" name="staff" defaultValue={filter.staffId ?? ''}>
            <option value="">{t('anyone')}</option>
            {staffList.map((s) => (
              <option key={s.id} value={s.id}>
                {s.leftAt ? t('left', { name: s.name }) : s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="fld">
          <label htmlFor="audit-action">{t('action')}</label>
          <select id="audit-action" name="action" defaultValue={filter.action ?? ''}>
            <option value="">{t('any')}</option>
            {groups.map(([group, actions]) => (
              <optgroup key={group} label={t(`groups.${group}`)}>
                {actions.map((a) => (
                  <option key={a} value={a}>
                    {t(`actions.${a}`)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="fld">
          <label htmlFor="audit-from">{t('from')}</label>
          <input id="audit-from" name="from" type="date" defaultValue={filter.from} />
        </div>
        <div className="fld">
          <label htmlFor="audit-to">{t('to')}</label>
          <input id="audit-to" name="to" type="date" defaultValue={filter.to} />
        </div>
        <div className="fld">
          <label htmlFor="audit-about">{t('about')}</label>
          <input id="audit-about" name="about" defaultValue={filter.about} />
        </div>
      </FilterBar>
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
                  <td data-l={t('col.about')}>
                    {e.link ? (
                      <Link className="link" href={auditHref(e.link)}>
                        {e.about || t('open')}
                      </Link>
                    ) : (
                      e.about
                    )}
                  </td>
                  <td data-l={t('col.reason')}>{e.reason ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {page.total > 0 && <TablePager name={t('title')} page={page} href={href} />}
        <p className="hint">{t('locked')}</p>
        {can('exportAudit') && page.total > 0 && (
          <form action="/api/audit" method="post">
            {Object.entries(chosen).map(([name, value]) =>
              value ? <input key={name} type="hidden" name={name} value={value} /> : null,
            )}
            <button type="submit" className="btn btn-line btn-sm">
              {t('download', { count: page.total })}
            </button>
          </form>
        )}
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
