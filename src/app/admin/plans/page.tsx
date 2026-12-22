import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { getStaffViewer } from '@/server/services/admin/core';
import { PlanDecide } from '@/features/admin/ContentForms';
import { AdminHead } from '@/features/admin/ui';
import { getPlanRows } from '@/server/services/admin/content';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.plans');
  return { title: t('title') };
}

/** Travel plans, reported ones first. Cities only; no address is ever shown. */
async function AdminPlansContent({ searchParams }: PageProps<'/admin/plans'>) {
  await connection();
  await getStaffViewer();
  const t = await getTranslations('admin.plans');
  const ta = await getTranslations('admin');
  const { open } = await searchParams;
  const rows = await getPlanRows();
  const selected = rows.find((r) => r.plan.id === open) ?? null;
  const day = (iso: string) =>
    new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(iso));

  return (
    <>
      <AdminHead eyebrow={t('eyebrow')} title={t('title')} />
      {selected && (
        <section className="card" aria-labelledby="plan-detail">
          <h2 className="t2" id="plan-detail">
            {t('detail', { route: selected.plan.route.join(' → '), count: selected.reports })}
          </h2>
          {selected.reasons.map((r, i) => (
            <blockquote key={i} className="note" style={{ margin: 0 }}>
              <span>“{r}”</span>
            </blockquote>
          ))}
          <p>{selected.plan.description}</p>
          {selected.plan.cancelled ? (
            <p className="muted">{t(selected.takenDown ? 'takenDown' : 'cancelled')}</p>
          ) : selected.plan.state === 'rejected' ? (
            <p>{t('rejectedFor', { reason: selected.plan.rejectionReason ?? '' })}</p>
          ) : selected.plan.state === 'underReview' ? (
            <div>
              <Link
                className="btn btn-sm btn-teal"
                href={`/admin/content/plan/${selected.plan.id}`}
              >
                {t('reviewPlan')}
              </Link>
            </div>
          ) : (
            <PlanDecide id={selected.plan.id} />
          )}
        </section>
      )}
      <section className="card" aria-label={t('title')}>
        <table className="tbl">
          <thead>
            <tr>
              <th scope="col">{t('col.route')}</th>
              <th scope="col">{t('col.by')}</th>
              <th scope="col">{t('col.dates')}</th>
              <th scope="col">{t('col.visible')}</th>
              <th scope="col">{t('col.reports')}</th>
              <th scope="col">
                <span className="sr-only">{ta('open')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ plan, posterName, reports, takenDown }) => (
              <tr key={plan.id}>
                <td data-l={t('col.route')}>
                  <b>{plan.route.join(' → ')}</b>
                </td>
                <td data-l={t('col.by')}>{posterName}</td>
                <td data-l={t('col.dates')}>
                  {day(plan.startDate)} – {day(plan.endDate)}
                </td>
                <td data-l={t('col.visible')}>
                  {takenDown ? (
                    <span className="tag tag-red">{t('takenDown')}</span>
                  ) : plan.cancelled ? (
                    <span className="tag tag-grey">{t('cancelled')}</span>
                  ) : plan.state === 'underReview' ? (
                    <span className="tag tag-amber">{t('underReview')}</span>
                  ) : plan.state === 'rejected' ? (
                    <span className="tag tag-red">{t('rejected')}</span>
                  ) : (
                    t(`visibility.${plan.visibility}`)
                  )}
                </td>
                <td data-l={t('col.reports')}>
                  {reports > 0 ? <span className="tag tag-red">{reports}</span> : 0}
                </td>
                <td className="act">
                  <Link
                    className={reports > 0 ? 'btn btn-sm btn-teal' : 'btn btn-sm btn-line'}
                    href={`/admin/plans?open=${plan.id}`}
                    aria-label={t('openRoute', { route: plan.route.join(' → ') })}
                  >
                    {reports > 0 ? t('review') : ta('open')}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

export default function AdminPlans(props: PageProps<'/admin/plans'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AdminPlansContent {...props} />
    </Suspense>
  );
}
