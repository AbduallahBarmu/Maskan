import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Avatar } from '@/components/Avatar';
import { formatDayMonth } from '@/lib/listings';
import { routes } from '@/lib/routes';
import { posterFacts, type PlanView } from '@/server/services/plans';

/**
 * A plan in the feed: route, dates, who posted it and what she is open to. Her own plans,
 * and plans she is in or asked to join, say so; she cannot report a plan she posted.
 */
export async function PlanCard({ view }: { view: PlanView }) {
  const t = await getTranslations('plans');
  const tc = await getTranslations('common');
  const { plan, poster } = view;
  const route = plan.route.join(' → ');
  const own = view.state === 'own';
  const role = own
    ? t('roleOwn')
    : view.state === 'accepted'
      ? t('roleIn')
      : view.state === 'requested'
        ? t('roleRequested')
        : null;
  return (
    <article className="card">
      <div className="between">
        <span className="cap">
          {tc('dateRange', {
            from: formatDayMonth(plan.startDate),
            to: formatDayMonth(plan.endDate),
          })}
        </span>
        {role && <span className="badge badge-on">{role}</span>}
      </div>
      <h2 className="t2">{route}</h2>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <Avatar name={poster.firstName} photo={poster.photo} verified />
        <div className="col-s" style={{ gap: 0 }}>
          <span className="strong">{poster.firstName}</span>
          <span className="muted">
            {[t('posterMeta'), ...posterFacts(view.posterStats, t)].join(' · ')}
          </span>
        </div>
      </div>
      <div className="row" style={{ gap: 8 }}>
        <span className="tag">{t(`purposes.${plan.purpose}`)}</span>
        <span className="tag">{t(`transports.${plan.transport}`)}</span>
        {plan.companions && <span className="tag tag-teal">{t('companions')}</span>}
        {plan.meetups && <span className="tag tag-teal">{t('meetups')}</span>}
      </div>
      <div className="row">
        <Link
          className="btn btn-teal"
          href={routes.plan(plan.id)}
          aria-label={own ? t('manageLabel', { route }) : t('viewLabel', { route })}
        >
          {own ? t('form.manage') : t('view')}
        </Link>
        {!own && (
          <Link className="btn btn-ghost" href={routes.report({ kind: 'plan', id: plan.id })}>
            {t('report')}
          </Link>
        )}
      </div>
    </article>
  );
}
