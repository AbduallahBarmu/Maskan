import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { MOCK_MODE } from '@/lib/mock-mode';
import { routes } from '@/lib/routes';
import { getEvent } from '@/server/services/events';
import { getMemberViewer } from '@/server/services/session';
import { SignInPrompt } from '@/components/SignInPrompt';
import { CancelEvent, CannotCome, ModerateEvent, RsvpButton, WithdrawRsvp } from './EventActions';
import { eventDay } from './format';

export async function EventDetail({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const now = new Date();
  const viewer = await getMemberViewer();
  const view = await getEvent(viewer?.id ?? '', id, now);
  if (!view) notFound();
  const t = await getTranslations('events');
  const { event, organizer, mine } = view;
  const when = event.endTime
    ? t('whenRange', { date: eventDay(event.date), start: event.startTime, end: event.endTime })
    : t('when', { date: eventDay(event.date), time: event.startTime });

  let panel: React.ReactNode;
  if (event.state === 'cancelled') {
    panel = (
      <>
        <span>
          <span className="tag">{t('detail.cancelledTag')}</span>
        </span>
        <p>{t('detail.cancelledBody')}</p>
        <div>
          <Link className="btn btn-teal" href={routes.events}>
            {t('detail.seeOthers')}
          </Link>
        </div>
      </>
    );
  } else if (event.state === 'finished') {
    panel = (
      <>
        <h2 className="t2">{t('detail.finishedTitle')}</h2>
        <p>{t('detail.finishedBody')}</p>
        <p className="hint">{t('detail.reviewsSoon')}</p>
      </>
    );
  } else if (view.isOrganizer) {
    panel =
      event.state === 'underReview' ? (
        <>
          <h2 className="t2">{t('detail.reviewTitle')}</h2>
          <span>
            <span className="tag tag-gold">{t('detail.reviewTag')}</span>
          </span>
          {MOCK_MODE && <ModerateEvent eventId={event.id} />}
        </>
      ) : event.state === 'rejected' ? (
        <>
          <h2 className="t2">{t('detail.rejectedTitle')}</h2>
          <p>
            <span className="strong">{t('detail.reasonLabel')}</span> {event.rejectionReason}
          </p>
          <div>
            <Link className="btn btn-line" href={routes.report({ kind: 'general' })}>
              {t('detail.appeal')}
            </Link>
          </div>
        </>
      ) : (
        <>
          <h2 className="t2">{t('detail.liveTitle')}</h2>
          <p>{t('attendees.titleBefore', { count: view.going })}</p>
          <div className="row">
            <Link className="btn btn-teal" href={routes.eventAttendees(event.id)}>
              {t('detail.attendees')}
            </Link>
            {view.threadId && (
              <Link className="btn btn-line" href={routes.thread(view.threadId)}>
                {t('detail.chat')}
              </Link>
            )}
            <CancelEvent eventId={event.id} />
          </div>
        </>
      );
  } else if (mine?.status === 'going') {
    panel = (
      <>
        <p className="strong">{t('detail.goingTitle')}</p>
        <span>
          <span className="tag tag-teal">{t('detail.goingTag')}</span>
        </span>
        <div className="row">
          {view.threadId && (
            <Link className="btn btn-teal" href={routes.thread(view.threadId)}>
              {t('detail.chat')}
            </Link>
          )}
          <CannotCome eventId={event.id} />
        </div>
      </>
    );
  } else if (mine?.status === 'waitlist') {
    panel = (
      <>
        <span>
          <span className="tag tag-gold">
            {t('detail.waitTag', { n: view.waitlistPosition ?? 1 })}
          </span>
        </span>
        <p>{t('detail.waitBody')}</p>
        <WithdrawRsvp eventId={event.id} label={t('detail.leaveWaitlist')} />
      </>
    );
  } else if (mine?.status === 'requested') {
    panel = (
      <>
        <h2 className="t2">{t('detail.requestedTitle')}</h2>
        <p>{t('detail.requestedBody', { name: organizer.firstName })}</p>
        <WithdrawRsvp eventId={event.id} label={t('detail.withdraw')} />
      </>
    );
  } else if (mine?.status === 'declined') {
    panel = (
      <>
        <h2 className="t2">{t('detail.declinedTitle')}</h2>
        <p>{t('detail.declinedBody')}</p>
        <div>
          <Link className="btn btn-teal" href={routes.events}>
            {t('detail.seeOthers')}
          </Link>
        </div>
      </>
    );
  } else if (!viewer) {
    panel = <SignInPrompt title={t('detail.signInTitle')} next={routes.event(event.id)} />;
  } else if (view.limited) {
    panel = (
      <>
        <h2 className="t2">{t('detail.limitedTitle')}</h2>
        <p>{t('detail.limitedBody')}</p>
      </>
    );
  } else if (view.placesLeft === 0) {
    panel = (
      <>
        <h2 className="t2">{t('detail.fullTitle')}</h2>
        <p>{t('detail.fullBody')}</p>
        <RsvpButton eventId={event.id} label={t('detail.joinWaitlist')} />
      </>
    );
  } else {
    panel = (
      <>
        <h2 className="t2">{t('detail.placesTitle', { count: view.placesLeft })}</h2>
        <p>{event.approval ? t('detail.approvalNote') : t('detail.pointAfter')}</p>
        <RsvpButton
          eventId={event.id}
          label={event.approval ? t('detail.ask') : t('detail.coming')}
        />
      </>
    );
  }

  return (
    <div className="col-l">
      <Link className="quiet link" href={routes.events}>
        <Icon name="arrowLeft" size={16} />
        {t('detail.back')}
      </Link>
      <div className="split">
        <div className="col">
          <span className="cap">{when}</span>
          <h1 className="d2">{event.title}</h1>
          <section className="card">
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <Avatar name={organizer.firstName} photo={organizer.photo} verified />
              <div className="col-s" style={{ gap: 0 }}>
                <span className="strong">{organizer.firstName}</span>
                <span className="muted">
                  {t('detail.organizerLine', { languages: organizer.languages.join(', ') })}
                </span>
              </div>
            </div>
            <p className="small">{t('detail.organizerFacts', { count: view.eventsHeld })}</p>
          </section>
          <section className="card">
            <h2 className="t2">{t('detail.about')}</h2>
            <p>{event.description}</p>
            <ul className="facts" style={{ gridTemplateColumns: 'minmax(0,1fr)' }}>
              <li className="fact">
                <i>
                  <Icon name="shield" size={18} />
                </i>
                <span>{t('detail.womenOnly')}</span>
              </li>
              <li className="fact">
                <i>
                  <Icon name="users" size={18} />
                </i>
                <span>{t('detail.capacity', { count: event.capacity })}</span>
              </li>
              <li className="fact">
                <i>
                  <Icon name="coin" size={18} />
                </i>
                <span>
                  {event.price === null
                    ? t('detail.free')
                    : t('detail.price', { price: event.price })}
                </span>
              </li>
              <li className="fact">
                <i>
                  <Icon name="globe" size={18} />
                </i>
                <span>{event.languages.join(' and ')}</span>
              </li>
              <li className="fact">
                <i>
                  <Icon name="pin" size={18} />
                </i>
                <span>
                  {view.meetingPoint
                    ? t('detail.meet', { point: view.meetingPoint })
                    : t('detail.areaOnly', { area: event.area })}
                </span>
              </li>
            </ul>
          </section>
          <Link className="quiet link" href={routes.report({ kind: 'event', id: event.id })}>
            {t('detail.report')}
          </Link>
        </div>
        <aside className="card">{panel}</aside>
      </div>
    </div>
  );
}
