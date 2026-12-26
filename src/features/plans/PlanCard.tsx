import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { formatDayMonth } from '@/lib/listings';
import { routes } from '@/lib/routes';
import { posterFacts, type PlanView } from '@/server/services/plans';
import { transportIcons } from './icons';

/**
 * A plan in the feed, as a ticket: dates, the route with a dot for each city, and who
 * posted it. The whole ticket opens the plan, where she can also report it. Her own plans,
 * and plans she is in or asked to join, say so.
 */
export async function PlanCard({ view, showPhoto }: { view: PlanView; showPhoto: boolean }) {
  const t = await getTranslations('plans');
  const { plan, poster } = view;
  const route = plan.route.join(' → ');
  const own = view.state === 'own';
  const left = Math.max(0, plan.places - view.taken);
  const role = own
    ? t('roleOwn')
    : view.state === 'accepted'
      ? t('roleIn')
      : view.state === 'requested'
        ? t('roleRequested')
        : null;
  return (
    <article className="ticket">
      <div className="tk-dates">
        <span className="tk-day">{formatDayMonth(plan.startDate)}</span>
        {plan.endDate !== plan.startDate && (
          <span>{t('until', { date: formatDayMonth(plan.endDate) })}</span>
        )}
      </div>

      <div className="tk-trip">
        {role && <span className="badge badge-on">{role}</span>}
        <h2>
          <span className="sr-only">{route}</span>
          <span className="tk-route" aria-hidden="true">
            {plan.route.map((city, i) => (
              <span key={i} className="tk-stop">
                {city}
              </span>
            ))}
          </span>
        </h2>
        <ul className="tk-facts">
          <li className="tk-by" title={t(`transports.${plan.transport}`)}>
            <Icon name={transportIcons[plan.transport]} size={24} />
            <span className="sr-only">{t(`transports.${plan.transport}`)}</span>
          </li>
          <li>{t(`purposes.${plan.purpose}`)}</li>
          {plan.companions && <li>{t('companions')}</li>}
          {plan.meetups && <li>{t('meetups')}</li>}
        </ul>
      </div>

      <div className="tk-side">
        <div className="tk-poster">
          <Avatar name={poster.firstName} photo={showPhoto ? poster.photo : undefined} verified />
          <div className="tk-who">
            <span className="strong">{poster.firstName}</span>
            {posterFacts(view.posterStats, t).map((fact) => (
              <span key={fact}>{fact}</span>
            ))}
          </div>
        </div>
        <div className="tk-end">
          <div className="tk-places">
            <span
              className="tk-people"
              role="img"
              aria-label={t('detail.places', { taken: view.taken, places: plan.places })}
            >
              {Array.from({ length: plan.places }, (_, i) => (
                <span key={i} className={i < view.taken ? 'on' : undefined}>
                  <Icon name="user" size={20} />
                </span>
              ))}
            </span>
            <span>{left > 0 ? t('placesLeft', { count: left }) : t('full')}</span>
          </div>
          {/* Its hit area is the whole ticket (globals.css). */}
          <Link
            className="tk-open"
            href={routes.plan(plan.id)}
            aria-label={own ? t('manageLabel', { route }) : t('viewLabel', { route })}
          >
            {own && t('form.manage')}
          </Link>
        </div>
      </div>
    </article>
  );
}

/** Placeholder that mirrors the ticket while plans load. */
export function PlanCardSkeleton() {
  return (
    <div className="ticket" aria-hidden="true">
      <div className="tk-dates">
        <div className="skel" style={{ width: 88, height: 26 }} />
        <div className="skel" style={{ width: 64 }} />
      </div>
      <div className="tk-trip">
        <div className="skel" style={{ width: '80%', height: 26 }} />
        <div className="skel" style={{ width: '50%' }} />
      </div>
      <div className="tk-side">
        <div className="tk-poster">
          <div className="skel" style={{ width: 48, height: 48, borderRadius: '50%' }} />
          <div className="skel" style={{ width: 90 }} />
        </div>
        <div className="skel" style={{ width: 130 }} />
      </div>
    </div>
  );
}
