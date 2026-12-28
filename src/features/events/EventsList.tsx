import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Icon } from '@/components/Icon';
import { KeyLink } from '@/components/KeyLink';
import { EVENT_KINDS } from '@/lib/event-rules';
import { routes } from '@/lib/routes';
import { hasAlert } from '@/server/services/alerts';
import { getEvents } from '@/server/services/events';
import { getMemberViewer } from '@/server/services/session';
import { EventCard, EventCardSkeleton } from './EventCard';
import { TellMe } from './EventActions';
import { kindIcons } from './format';

type Search = Record<string, string | string[] | undefined>;

export async function EventsList({ searchParams }: { searchParams: Promise<Search> }) {
  await connection();
  const now = new Date();
  const wanted = (await searchParams).kind;
  const kind = EVENT_KINDS.find((k) => k === wanted);
  const t = await getTranslations('events');
  const viewer = await getMemberViewer();
  const list = await getEvents(viewer?.id ?? '', { kind }, now);

  return (
    <div className="col-l">
      <div className="between">
        <h1 className="d2">{t('title')}</h1>
        <div className="row">
          <KeyLink color="brown" href={routes.plans} label={t('plans')} />
          <KeyLink color="olive" href={routes.createEvent} label={t('create')} />
        </div>
      </div>
      {/* One kind at a time, as plain links; pressing the chosen one again shows them all. */}
      <nav className="row ev-kinds" aria-label={t('filters.label')}>
        {EVENT_KINDS.map((k) => (
          <Link
            key={k}
            className={k === kind ? 'chip on' : 'chip'}
            href={k === kind ? routes.events : `${routes.events}?kind=${k}`}
            aria-pressed={k === kind}
            role="button"
            scroll={false}
          >
            <Icon name={kindIcons[k]} />
            {t(`form.categories.${k}`)}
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
            {kind && (
              <Link className="btn btn-line" href={routes.events}>
                {t('clear')}
              </Link>
            )}
          </div>
        </section>
      ) : (
        <div className="ev-tickets">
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
      <div className="ev-tickets">
        <EventCardSkeleton />
        <EventCardSkeleton />
        <EventCardSkeleton />
      </div>
    </div>
  );
}
