import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { routes } from '@/lib/routes';
import { formatAverage } from '@/lib/member-stats';
import { getEvent } from '@/server/services/events';
import { getRatings } from '@/server/services/reviews';
import { maySeeProfilePhotos } from '@/server/services/profile-photos';
import { getMemberViewer } from '@/server/services/session';
import { SignInPrompt } from '@/components/SignInPrompt';
import { VerifyFirst } from '@/components/VerifyFirst';
import { canRequestToBook } from '@/lib/booking-rules';
import { eventPicture } from '@/lib/event-rules';
import { CancelEvent, CannotCome, RsvpButton, StillComing, WithdrawRsvp } from './EventActions';
import { eventDay } from './format';
import { PosterArt, posterClass } from './PosterArt';
import { WriteReviewsLink } from '@/features/reviews/WriteReviewsLink';
import { DecisionAppeal } from '@/features/safety/DecisionAppeal';
import { getDecisionAppeal } from '@/server/services/reports';

export async function EventDetail({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const now = new Date();
  const viewer = await getMemberViewer();
  const view = await getEvent(viewer?.id ?? '', id, now);
  if (!view) notFound();
  const t = await getTranslations('events');
  const { event, organizer, mine } = view;
  const picture = eventPicture(event, 'banner');
  const rated = (await getRatings(now)).about(organizer.id, 'organizer');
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
        <WriteReviewsLink memberId={viewer?.id ?? ''} kind="event" subjectId={event.id} now={now} />
      </>
    );
  } else if (event.state === 'rejected' && !view.isOrganizer) {
    panel = (
      <>
        <h2 className="t2">{t('detail.notGoingAheadTitle')}</h2>
        <p>{t('detail.notGoingAheadBody')}</p>
        <div>
          <Link className="btn btn-teal" href={routes.events}>
            {t('detail.seeOthers')}
          </Link>
        </div>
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
          <p>{t(view.going > 0 ? 'detail.reviewAgainBody' : 'detail.reviewBody')}</p>
          <div className="row">
            {view.going > 0 && (
              <Link className="btn btn-teal" href={routes.eventAttendees(event.id)}>
                {t('detail.attendees')}
              </Link>
            )}
            {view.threadId && (
              <Link className="btn btn-line" href={routes.thread(view.threadId)}>
                {t('detail.chat')}
              </Link>
            )}
            <Link className="btn btn-line" href={routes.editEvent(event.id)}>
              {t('detail.edit')}
            </Link>
            <CancelEvent eventId={event.id} />
          </div>
        </>
      ) : event.state === 'rejected' ? (
        <>
          <h2 className="t2">
            {t(view.takenDown ? 'detail.takenDownTitle' : 'detail.rejectedTitle')}
          </h2>
          <p>
            <span className="strong">{t('detail.reasonLabel')}</span> {event.rejectionReason}
          </p>
          <DecisionAppeal
            appeal={await getDecisionAppeal(organizer.id, 'event', event.id)}
            kind="event"
            id={event.id}
          />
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
            <Link className="btn btn-line" href={routes.editEvent(event.id)}>
              {t('detail.edit')}
            </Link>
            <CancelEvent eventId={event.id} />
          </div>
        </>
      );
  } else if (mine?.status === 'going' && mine.askStillComing) {
    panel = (
      <>
        <h2 className="t2">{t('detail.stillComingTitle')}</h2>
        <p>
          {t('when', { date: eventDay(event.date), time: event.startTime })} · {event.meetingPoint}
        </p>
        <p className="strong">{t('detail.stillComingBody')}</p>
        <div className="row">
          <StillComing eventId={event.id} />
          <CannotCome eventId={event.id} />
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
  } else if (!canRequestToBook(viewer)) {
    panel = (
      <VerifyFirst
        title={t('detail.gateTitle')}
        body={t('detail.gateBody')}
        action={t('detail.verify')}
        next={routes.event(event.id)}
      />
    );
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
      <header className={`${posterClass(event)} po-banner`}>
        {picture ? (
          // Already sized on the server, and private: the browser asks for it with her session.
          // eslint-disable-next-line @next/next/no-img-element
          <img className="po-photo" src={picture} alt={t('pictureAlt', { title: event.title })} />
        ) : (
          <PosterArt category={event.category} />
        )}
        <div className="po-text">
          <p>{when}</p>
          <h1>{event.title}</h1>
          <p>{event.area}</p>
        </div>
      </header>
      <div className="split">
        {/* First, so on phones it is under the banner; beside the rest on wide screens. */}
        <aside className="card split-side">{panel}</aside>
        <div className="col">
          <section className="card">
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <Avatar
                name={organizer.firstName}
                photo={maySeeProfilePhotos(viewer) ? organizer.photo : undefined}
                verified
              />
              <div className="col-s" style={{ gap: 0 }}>
                <span className="strong">{organizer.firstName}</span>
                <span className="muted">
                  {t('detail.organizerLine', { languages: organizer.languages.join(', ') })}
                </span>
              </div>
            </div>
            <p className="small">
              {t('detail.organizerFacts', { count: view.eventsHeld })}
              {rated.average !== null &&
                ` · ${t('detail.organizerRated', {
                  average: formatAverage(rated.average),
                  count: rated.count,
                })}`}
            </p>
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
          {!view.isOrganizer && (
            <Link className="quiet link" href={routes.report({ kind: 'event', id: event.id })}>
              {t('detail.report')}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
