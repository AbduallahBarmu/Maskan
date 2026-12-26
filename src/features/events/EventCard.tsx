import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Icon } from '@/components/Icon';
import { eventPicture } from '@/lib/event-rules';
import { routes } from '@/lib/routes';
import type { EventView } from '@/server/services/events';
import { eventDay } from './format';
import { PosterArt, posterClass } from './PosterArt';

/** An event as a poster: a drawing of what kind it is, the day, and the title. The whole poster opens it. */
export async function EventCard({ view }: { view: EventView }) {
  const t = await getTranslations('events');
  const { event } = view;
  const status = view.isOrganizer
    ? t('organizing')
    : view.mine?.status === 'going'
      ? t('going')
      : event.approval && view.placesLeft > 0
        ? t('approval')
        : null;
  const picture = eventPicture(event, 'card');
  return (
    <article className={posterClass(event)}>
      <div className={picture ? 'po-top on-photo' : 'po-top'}>
        <p>
          <span className="po-day">{eventDay(event.date)}</span>
          <span>{event.startTime}</span>
        </p>
        {status && <span className="po-status">{status}</span>}
      </div>
      {picture ? (
        // Already sized on the server, and private: the browser asks for it with her session.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className="po-photo"
          src={picture}
          alt={t('pictureAlt', { title: event.title })}
          loading="lazy"
        />
      ) : (
        <PosterArt category={event.category} />
      )}
      <div className="po-text">
        <h2>{event.title}</h2>
        <ul>
          <li>
            <Icon name="pin" />
            {event.area}
          </li>
          <li>
            <Icon name="globe" />
            {event.languages.join(' and ')}
          </li>
          <li>
            <Icon name="user" />
            {t('organizedBy', { name: view.organizer.firstName })}
          </li>
          <li>
            <Icon name="users" />
            {view.placesLeft === 0 ? t('full') : t('placesLeft', { count: view.placesLeft })}
          </li>
        </ul>
      </div>
      {/* Its hit area is the whole poster (globals.css). */}
      <Link
        className="po-open"
        href={routes.event(event.id)}
        aria-label={t('viewLabel', { title: event.title })}
      />
    </article>
  );
}

/** Placeholder with the poster's shape while events load. */
export function EventCardSkeleton() {
  return <div className="poster skel" aria-hidden="true" />;
}
