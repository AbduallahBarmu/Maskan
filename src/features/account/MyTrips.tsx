import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { eventDay } from '@/features/events/format';
import { formatDayMonth } from '@/lib/listings';
import { routes } from '@/lib/routes';
import { groupStays } from '@/lib/stay-rules';
import { getJoinedEvents, type EventView } from '@/server/services/events';
import { getMyPlans, type PlanView } from '@/server/services/plans';
import { getStays } from '@/server/services/stays';

/**
 * Her own trips, on her account: stays she booked, plans she posted or joined, and
 * events she is going to. The Trips tab is only for finding plans to join.
 */
/** `traveler`: only women who travel have stays; a host-only account does not. */
/** `eventsFirst`: she chose Organizing, so her events lead. */
export async function MyTrips({
  memberId,
  traveler,
  eventsFirst = false,
}: {
  memberId: string;
  traveler: boolean;
  eventsFirst?: boolean;
}) {
  await connection();
  const now = new Date();
  const t = await getTranslations('account.myTrips');
  const tp = await getTranslations('plans');
  const tc = await getTranslations('common');
  const [stays, plans, events] = await Promise.all([
    getStays(memberId, now),
    getMyPlans(memberId, now),
    getJoinedEvents(memberId, now),
  ]);
  const next = groupStays(stays).upcoming[0];
  const current = plans.filter((v) => v.state !== 'archived' && v.state !== 'cancelled');
  const planRole = (v: PlanView) =>
    v.state === 'own'
      ? tp('roleOwn')
      : v.state === 'requested'
        ? tp('roleRequested')
        : tp('roleIn');
  const eventRole = (v: EventView) =>
    v.isOrganizer
      ? v.event.state === 'live'
        ? t('eventStates.organizing')
        : t(`eventStates.${v.event.state as 'underReview' | 'rejected'}`)
      : t(`eventStates.${v.mine!.status as 'going' | 'waitlist' | 'requested'}`);

  const eventsCard = (
    <section className="card" aria-labelledby="my-events">
      <h2 className="h4" id="my-events">
        {t('events')}
      </h2>
      {events.length === 0 && <p className="muted">{t('eventsNone')}</p>}
      {events.map((v) => (
        <div key={v.event.id} className="li">
          <div className="col-s" style={{ gap: 0, flex: 1, minWidth: 180 }}>
            <span className="strong">{v.event.title}</span>
            <span className="muted">
              {eventDay(v.event.date)} · {v.event.startTime}
            </span>
          </div>
          <span className="tag tag-teal">{eventRole(v)}</span>
          <Link
            className="btn btn-line btn-sm"
            href={routes.event(v.event.id)}
            aria-label={t('openLabel', { name: v.event.title })}
          >
            {t('open')}
          </Link>
        </div>
      ))}
      <div>
        <Link className="btn btn-line" href={routes.events}>
          {t('findEvent')}
        </Link>
      </div>
    </section>
  );

  return (
    <>
      {eventsFirst && eventsCard}
      {traveler && (
        <section className="card" aria-labelledby="my-stays">
          <h2 className="h4" id="my-stays">
            {t('stays')}
          </h2>
          <p className="muted">
            {next
              ? t('staysNext', {
                  title: next.listing.title,
                  dates: tc('dateRange', {
                    from: formatDayMonth(next.stay.checkIn),
                    to: formatDayMonth(next.stay.checkOut),
                  }),
                })
              : t('staysNone')}
          </p>
          <div>
            <Link className="btn btn-line" href={routes.myStays}>
              {t('openStays')}
            </Link>
          </div>
        </section>
      )}

      <section className="card" aria-labelledby="my-plans">
        <h2 className="h4" id="my-plans">
          {t('plans')}
        </h2>
        {current.length === 0 && <p className="muted">{t('plansNone')}</p>}
        {current.map((v) => {
          const route = v.plan.route.join(' → ');
          return (
            <div key={v.plan.id} className="li">
              <div className="col-s" style={{ gap: 0, flex: 1, minWidth: 180 }}>
                <span className="strong">{route}</span>
                <span className="muted">
                  {tc('dateRange', {
                    from: formatDayMonth(v.plan.startDate),
                    to: formatDayMonth(v.plan.endDate),
                  })}
                </span>
              </div>
              <span className="tag tag-gold">{planRole(v)}</span>
              <Link
                className="btn btn-line btn-sm"
                href={routes.plan(v.plan.id)}
                aria-label={t('openLabel', { name: route })}
              >
                {t('open')}
              </Link>
            </div>
          );
        })}
        <div className="row">
          <Link className="btn btn-line" href={routes.plans}>
            {t('findPlan')}
          </Link>
          <Link className="btn btn-ghost" href={routes.postPlan}>
            {t('postPlan')}
          </Link>
        </div>
      </section>
      {!eventsFirst && eventsCard}
    </>
  );
}

export async function MyTripsSkeleton() {
  const t = await getTranslations('account.myTrips');
  return (
    <section className="card" role="status">
      <span className="muted">{t('loading')}</span>
      <div className="skel" />
    </section>
  );
}
