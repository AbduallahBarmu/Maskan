import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Avatar } from '@/components/Avatar';
import { formatDayMonth } from '@/lib/listings';
import { routes } from '@/lib/routes';
import type { PlanView } from '@/server/services/plans';

/** A plan in the feed: route, dates, who posted it and what she is open to. */
export async function PlanCard({ view, roleLabel }: { view: PlanView; roleLabel?: string }) {
  const t = await getTranslations('plans');
  const tc = await getTranslations('common');
  const { plan, poster } = view;
  const route = plan.route.join(' → ');
  return (
    <article className="card">
      <span className="cap">
        {tc('dateRange', {
          from: formatDayMonth(plan.startDate),
          to: formatDayMonth(plan.endDate),
        })}
      </span>
      <h2 className="t2">{route}</h2>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <Avatar name={poster.firstName} photo={poster.photo} verified />
        <div className="col-s" style={{ gap: 0 }}>
          <span className="strong">{poster.firstName}</span>
          <span className="muted">{t('posterMeta')}</span>
        </div>
      </div>
      <div className="row" style={{ gap: 8 }}>
        <span className="tag">{t(`purposes.${plan.purpose}`)}</span>
        <span className="tag">{t(`transports.${plan.transport}`)}</span>
        {plan.companions && <span className="tag tag-teal">{t('companions')}</span>}
        {plan.meetups && <span className="tag tag-teal">{t('meetups')}</span>}
        {roleLabel && <span className="tag tag-gold">{roleLabel}</span>}
      </div>
      <div className="row">
        <Link
          className="btn btn-teal"
          href={routes.plan(plan.id)}
          aria-label={t('viewLabel', { route })}
        >
          {t('view')}
        </Link>
        <Link className="btn btn-ghost" href={routes.report}>
          {t('report')}
        </Link>
      </div>
    </article>
  );
}
