import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Icon } from '@/components/Icon';
import { eventPicture } from '@/lib/event-rules';
import { routes } from '@/lib/routes';
import type { EventView } from '@/server/services/events';
import { EventTicket } from './EventTicket';
import { eventDay } from './format';
import { PosterArt, posterClass } from './PosterArt';

/** An event as a paper ticket: what it is on the body, when it is on the stub. All of it opens the event. */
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
  const [weekday, ...date] = eventDay(event.date).split(' ');
  return (
    <article className={posterClass(event, 'ev-ticket')}>
      <EventTicket
        href={routes.event(event.id)}
        art={
          picture ? (
            // Already sized on the server, and private: the browser asks for it with her session.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={picture}
              alt={t('pictureAlt', { title: event.title })}
              loading="lazy"
              draggable={false}
            />
          ) : (
            <PosterArt category={event.category} wide />
          )
        }
        stub={
          <div className="et-stub">
            <p>
              <span>{weekday}</span>
              <span className="et-date">{date.join(' ')}</span>
              <span>{event.startTime}</span>
            </p>
            <p>{view.placesLeft === 0 ? t('full') : t('placesLeft', { count: view.placesLeft })}</p>
          </div>
        }
      >
        <div className="et-body">
          {status && <span className="po-status">{status}</span>}
          <div className="et-foot">
            <h2>{event.title}</h2>
            <ul>
              <li>
                <Icon name="pin" />
                <span>{event.area}</span>
              </li>
              <li>
                <Icon name="globe" />
                <span>{event.languages.join(' and ')}</span>
              </li>
              <li>
                <Icon name="user" />
                <span>{t('organizedBy', { name: view.organizer.firstName })}</span>
              </li>
            </ul>
          </div>
          <Link
            className="et-open"
            href={routes.event(event.id)}
            aria-label={t('viewLabel', { title: event.title })}
            draggable={false}
          />
        </div>
      </EventTicket>
    </article>
  );
}

/** Placeholder with the ticket's shape while events load. */
export function EventCardSkeleton() {
  return <div className="et-skel skel" aria-hidden="true" />;
}
