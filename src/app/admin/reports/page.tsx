import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { AdminHead, FilterTabs, PriorityTag, Sla, Who } from '@/features/admin/ui';
import { getStaffNames, getStaffViewer } from '@/server/services/admin/core';
import { getReportCounts, getReportRows, type ReportFilter } from '@/server/services/admin/reports';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.reports');
  return { title: t('title') };
}

const filters: ReportFilter[] = [
  'open',
  'urgent',
  'mine',
  'investigating',
  'resolved',
  'dismissed',
];

/** Reports, urgent first, then oldest. Closed filters show the newest first. */
async function AdminReportsContent({ searchParams }: PageProps<'/admin/reports'>) {
  await connection();
  const now = new Date();
  const t = await getTranslations('admin');
  const tc = await getTranslations('messages.categories');
  const { show } = await searchParams;
  const filter: ReportFilter = filters.includes(show as ReportFilter)
    ? (show as ReportFilter)
    : 'open';
  const { staff } = await getStaffViewer();
  const staffName = await getStaffNames();
  const [rows, counts] = await Promise.all([
    getReportRows(filter, staff.id, now),
    getReportCounts(staff.id),
  ]);
  const closed = filter === 'resolved' || filter === 'dismissed';
  const count = (f: ReportFilter) =>
    f === 'open' || f === 'urgent' || f === 'mine' || f === 'investigating' ? counts[f] : undefined;

  return (
    <>
      <AdminHead eyebrow={t('reports.eyebrow')} title={t('reports.title')} />
      <FilterTabs
        label={t('reports.filterLabel')}
        tabs={filters.map((f) => ({
          href: f === 'open' ? '/admin/reports' : `/admin/reports?show=${f}`,
          label:
            count(f) === undefined
              ? t(`reports.filter.${f}`)
              : t('reports.filterCount', { label: t(`reports.filter.${f}`), count: count(f)! }),
          on: f === filter,
        }))}
      />
      <section className="card" aria-label={t(`reports.filter.${filter}`)}>
        {rows.length === 0 ? (
          <div className="col-s" style={{ alignItems: 'center', textAlign: 'center', padding: 24 }}>
            <h2 className="t2">{t(closed ? 'reports.emptyClosed' : 'reports.emptyTitle')}</h2>
            {!closed && <p className="muted">{t('reports.emptyBody')}</p>}
            {!closed && (
              <Link className="btn btn-line btn-sm" href="/admin/reports?show=resolved">
                {t('reports.seeResolved')}
              </Link>
            )}
          </div>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th scope="col">{t('reports.col.priority')}</th>
                <th scope="col">{t('reports.col.case')}</th>
                <th scope="col">{t('reports.col.category')}</th>
                <th scope="col">{t('reports.col.about')}</th>
                <th scope="col">{t('reports.col.assigned')}</th>
                <th scope="col">{closed ? t('reports.col.status') : t('reports.col.left')}</th>
                <th scope="col">
                  <span className="sr-only">{t('open')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.report.id}>
                  <td data-l={t('reports.col.priority')}>
                    <PriorityTag priority={row.priority} />
                  </td>
                  <td data-l={t('reports.col.case')}>
                    <b>{row.report.reference}</b>
                  </td>
                  <td data-l={t('reports.col.category')}>{tc(row.report.category)}</td>
                  <td data-l={t('reports.col.about')}>
                    <Who
                      name={row.about.label || t('reports.general')}
                      sub={row.about.detail ?? t(`reports.kind.${row.about.kind}`)}
                    />
                  </td>
                  <td data-l={t('reports.col.assigned')}>
                    {row.assignedTo ? (
                      row.assignedTo === staff.id ? (
                        t('reports.you')
                      ) : (
                        staffName(row.assignedTo)
                      )
                    ) : (
                      <span className="muted">{t('reports.unassigned')}</span>
                    )}
                  </td>
                  <td data-l={closed ? t('reports.col.status') : t('reports.col.left')}>
                    {closed ? (
                      <span className="tag tag-grey">
                        {t(`reports.status.${row.report.status}`)}
                      </span>
                    ) : row.left ? (
                      <Sla left={row.left} />
                    ) : (
                      <span className="muted">{t(`reports.status.${row.report.status}`)}</span>
                    )}
                  </td>
                  <td className="act">
                    <Link
                      className={
                        row.priority === 'urgent' && !closed
                          ? 'btn btn-sm btn-teal'
                          : 'btn btn-sm btn-line'
                      }
                      href={`/admin/reports/${row.report.id}`}
                      aria-label={t('reports.openCase', { ref: row.report.reference })}
                    >
                      {t('open')}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="hint">{t('reports.supervisorNote')}</p>
      </section>
    </>
  );
}

export default function AdminReports(props: PageProps<'/admin/reports'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AdminReportsContent {...props} />
    </Suspense>
  );
}
