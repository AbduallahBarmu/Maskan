import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { routes } from '@/lib/routes';
import type { EventView } from '@/server/services/events';
import { eventDay } from './format';

export async function EventCard({ view }: { view: EventView }) {
  const t = await getTranslations('events');
  const { event } = view;
  const tag = view.isOrganizer
    ? { label: t('organizing'), tone: 'tag tag-teal' }
    : view.mine?.status === 'going'
      ? { label: t('going'), tone: 'tag tag-teal' }
      : view.placesLeft === 0
        ? { label: t('full'), tone: 'tag' }
        : event.approval
          ? { label: t('approval'), tone: 'tag tag-gold' }
          : { label: t('placesLeft', { count: view.placesLeft }), tone: 'tag tag-gold' };
  return (
    <article className="card">
      <div className="between">
        <span className={tag.tone}>{tag.label}</span>
        <span className="cap">
          {t('when', { date: eventDay(event.date), time: event.startTime })}
        </span>
      </div>
      <h2 className="t2">{event.title}</h2>
      <p className="muted">
        {t('meta', { area: event.area, languages: event.languages.join(' and ') })}
      </p>
      <span className="small">
        {view.organizer.firstName} · {t('organizerBadge')}
      </span>
      <div>
        <Link
          className="btn btn-line"
          href={routes.event(event.id)}
          aria-label={t('viewLabel', { title: event.title })}
        >
          {t('view')}
        </Link>
      </div>
    </article>
  );
}
