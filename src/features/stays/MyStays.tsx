import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/EmptyState';
import { routes } from '@/lib/routes';
import { groupStays } from '@/lib/stay-rules';
import { getCurrentMember } from '@/server/services/session';
import { getStays, type StayView } from '@/server/services/stays';
import { StaySlip } from './StaySlip';

/** Her stays, coming up and past. Read per request: statuses depend on the time. */
export async function MyStays() {
  await connection();
  const now = new Date();
  const t = await getTranslations('stays');
  const member = await getCurrentMember('traveler');
  const { upcoming, past } = groupStays(await getStays(member.id, now));

  if (upcoming.length === 0 && past.length === 0) {
    return (
      <EmptyState
        headingLevel={1}
        title={t('emptyTitle')}
        body={t('emptyBody')}
        actions={
          <Link className="btn btn-teal" href={routes.search}>
            {t('search')}
          </Link>
        }
      />
    );
  }

  function action(view: StayView) {
    const host = view.listing.host.firstName;
    const href = routes.stay(view.stay.id);
    switch (view.status) {
      case 'confirmed':
        return (
          <Link className="btn btn-teal" href={href}>
            {t('open.stay')}
          </Link>
        );
      case 'requested':
        return (
          <Link className="btn btn-line" href={href}>
            {t('open.request')}
          </Link>
        );
      case 'question':
        return (
          <Link className="btn btn-teal" href={href}>
            {t('open.answer', { host })}
          </Link>
        );
      case 'completed':
        return (
          <Link className="btn btn-line" href={href}>
            {t('open.review')}
          </Link>
        );
      default:
        return (
          <Link className="btn btn-ghost" href={href}>
            {t('open.details')}
          </Link>
        );
    }
  }

  const list = (views: StayView[]) =>
    views.map((view) => (
      <div key={view.stay.id} className="col-s" style={{ gap: 10 }}>
        <StaySlip view={view} now={now} />
        <div className="row">{action(view)}</div>
      </div>
    ));

  return (
    <div className="col-l">
      <h1 className="d2">{t('title')}</h1>
      <div className="g2">
        <section className="col" aria-labelledby="stays-upcoming">
          <h2 className="t" id="stays-upcoming">
            {t('upcoming')}
          </h2>
          {upcoming.length > 0 ? list(upcoming) : <p className="muted">{t('noneUpcoming')}</p>}
        </section>
        {past.length > 0 && (
          <section className="col" aria-labelledby="stays-past">
            <h2 className="t" id="stays-past">
              {t('past')}
            </h2>
            {list(past)}
          </section>
        )}
      </div>
    </div>
  );
}

/** Same shape as the list while it loads. */
export async function MyStaysSkeleton() {
  const t = await getTranslations('stays');
  return (
    <div className="col-l">
      <h1 className="d2">{t('title')}</h1>
      <div className="card" role="status">
        <span className="muted">{t('loading')}</span>
        <div className="skel" />
        <div className="skel" style={{ width: '65%' }} />
        <div className="skel" />
        <div className="skel" style={{ width: '65%' }} />
      </div>
    </div>
  );
}
