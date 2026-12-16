import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Badge } from '@/components/Badge';
import { EVENT_FILTER_KEYS, type EventFilters } from '@/lib/event-rules';
import { routes } from '@/lib/routes';
import { getEvents, getMyEvents } from '@/server/services/events';
import { getCurrentMember } from '@/server/services/session';
import { EventCard } from './EventCard';
import { TellMe } from './EventActions';

type Search = Record<string, string | string[] | undefined>;

/** Filters are chips that each toggle one query parameter, so they work as plain links. */
function read(search: Search): EventFilters {
  return Object.fromEntries(EVENT_FILTER_KEYS.map((k) => [k, search[k] === '1'])) as EventFilters;
}

function hrefWith(filters: EventFilters, key: keyof EventFilters): string {
  const next = { ...filters, [key]: !filters[key] };
  const query = new URLSearchParams(
    EVENT_FILTER_KEYS.filter((k) => next[k]).map((k) => [k, '1']),
  ).toString();
  return query ? `${routes.events}?${query}` : routes.events;
}

export async function EventsList({ searchParams }: { searchParams: Promise<Search> }) {
  await connection();
  const now = new Date();
  const filters = read(await searchParams);
  const t = await getTranslations('events');
  const member = await getCurrentMember();
  const [list, mine] = await Promise.all([
    getEvents(member.id, filters, now),
    getMyEvents(member.id, now),
  ]);
  const filtered = EVENT_FILTER_KEYS.some((k) => filters[k]);
  // Her own events in review or not approved show here, since the list only has live ones.
  const pending = mine.filter(
    (v) => v.event.state === 'underReview' || v.event.state === 'rejected',
  );

  return (
    <div className="col-l">
      <div className="between">
        <h1 className="d2">{t('title')}</h1>
        <div className="row">
          <Link className="btn btn-teal" href={routes.createEvent}>
            {t('create')}
          </Link>
          <Link className="btn btn-line" href={routes.plans}>
            {t('plans')}
          </Link>
        </div>
      </div>
      <span>
        <Badge tone="proposal">{t('proposal')}</Badge>
      </span>
      <nav className="row" aria-label={t('filters.label')}>
        {EVENT_FILTER_KEYS.map((k) => (
          <Link
            key={k}
            className={filters[k] ? 'chip on' : 'chip'}
            href={hrefWith(filters, k)}
            aria-pressed={filters[k]}
            role="button"
            scroll={false}
          >
            {t(`filters.${k}`)}
          </Link>
        ))}
      </nav>

      {pending.length > 0 && (
        <section className="col" aria-labelledby="my-events">
          <h2 className="t2" id="my-events">
            {t('yours')}
          </h2>
          {pending.map((v) => (
            <div key={v.event.id} className="card li">
              <span className="strong">{v.event.title}</span>
              <span className="tag">{t(`states.${v.event.state}`)}</span>
              <Link className="btn btn-line btn-sm" href={routes.event(v.event.id)}>
                {t('view')}
              </Link>
            </div>
          ))}
        </section>
      )}

      {list.length === 0 ? (
        <section className="card">
          <h2 className="t2">{t('emptyTitle')}</h2>
          <p>{t('emptyBody')}</p>
          <div className="row">
            <TellMe />
            {filtered && (
              <Link className="btn btn-line" href={routes.events}>
                {t('clear')}
              </Link>
            )}
          </div>
        </section>
      ) : (
        <div className="g2">
          {list.map((v) => (
            <EventCard key={v.event.id} view={v} />
          ))}
        </div>
      )}
    </div>
  );
}

export async function EventsSkeleton() {
  const t = await getTranslations('events');
  return (
    <div className="col-l">
      <h1 className="d2">{t('title')}</h1>
      <div className="card" role="status">
        <span className="muted">{t('loading')}</span>
        <div className="skel" />
        <div className="skel" style={{ width: '65%' }} />
      </div>
    </div>
  );
}
