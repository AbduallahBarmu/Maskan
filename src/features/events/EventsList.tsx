import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { EVENT_FILTER_KEYS, type EventFilters } from '@/lib/event-rules';
import { routes } from '@/lib/routes';
import { hasAlert } from '@/server/services/alerts';
import { getEvents } from '@/server/services/events';
import { getMemberViewer } from '@/server/services/session';
import { EventCard, EventCardSkeleton } from './EventCard';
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
  const viewer = await getMemberViewer();
  const list = await getEvents(viewer?.id ?? '', filters, now);
  const filtered = EVENT_FILTER_KEYS.some((k) => filters[k]);

  return (
    <div className="col-l">
      <div className="between">
        <h1 className="d2">{t('title')}</h1>
        <div className="row">
          <Link className="btn btn-ghost" href={routes.plans}>
            {t('plans')}
          </Link>
          <Link className="btn btn-teal" href={routes.createEvent}>
            {t('create')}
          </Link>
        </div>
      </div>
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

      {list.length === 0 ? (
        <section className="tnote tempty">
          <h2 className="t2">{t('emptyTitle')}</h2>
          <p>{t('emptyBody')}</p>
          <div className="row">
            <TellMe
              signedIn={!!viewer}
              told={viewer ? await hasAlert(viewer.id, 'event', '') : false}
            />
            {filtered && (
              <Link className="btn btn-line" href={routes.events}>
                {t('clear')}
              </Link>
            )}
          </div>
        </section>
      ) : (
        <div className="posters">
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
      <span className="sr-only" role="status">
        {t('loading')}
      </span>
      <div className="posters">
        <EventCardSkeleton />
        <EventCardSkeleton />
        <EventCardSkeleton />
      </div>
    </div>
  );
}
