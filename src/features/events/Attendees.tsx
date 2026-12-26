import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { Note } from '@/components/Note';
import { routes } from '@/lib/routes';
import { getEvent } from '@/server/services/events';
import { getCurrentMember } from '@/server/services/session';
import { AnswerRsvp, CheckInBox, FinishEvent } from './EventActions';

/** The organizer's list: requests to answer, who is going and, on the day, check-in. */
export async function Attendees({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const member = await getCurrentMember();
  const view = await getEvent(member.id, id, new Date());
  const reviewing = view?.event.state === 'underReview' && view.going > 0;
  if (
    !view?.isOrganizer ||
    (view.event.state !== 'live' && view.event.state !== 'finished' && !reviewing)
  ) {
    notFound();
  }
  const finished = view.event.state === 'finished';
  const t = await getTranslations('events.attendees');
  const attendees = view.attendees ?? [];
  const requests = view.requests ?? [];

  return (
    <div className="col-l">
      <div className="narrow col">
        <Link className="quiet link" href={routes.event(id)}>
          <Icon name="arrowLeft" size={16} />
          {t('back')}
        </Link>
        <h1 className="d2">
          {view.canCheckIn
            ? t('title', { count: attendees.length })
            : t('titleBefore', { count: attendees.length })}
        </h1>
        <p className="muted">{view.event.title}</p>
        {finished && (
          <Note icon="check" tone="teal">
            {t('finishedToast')}
          </Note>
        )}

        {requests.length > 0 && !finished && (
          <section className="card" aria-labelledby="rsvp-requests">
            <h2 className="t2" id="rsvp-requests">
              {t('requests')}
            </h2>
            {reviewing && <p className="hint">{t('reviewing')}</p>}
            {requests.map(({ rsvp, profile }) => (
              <div key={rsvp.memberId} className="li">
                <div className="row" style={{ flex: 1, minWidth: 180, flexWrap: 'nowrap' }}>
                  <Avatar name={profile.firstName} photo={profile.photo} verified />
                  <span className="strong">{profile.firstName}</span>
                </div>
                <AnswerRsvp
                  eventId={id}
                  memberId={rsvp.memberId}
                  name={profile.firstName}
                  canAccept={!reviewing}
                />
              </div>
            ))}
          </section>
        )}

        <section className="card">
          {!view.canCheckIn && !finished && <p className="hint">{t('checkInOpens')}</p>}
          {attendees.length === 0 && <p className="muted">{t('nobody')}</p>}
          {attendees.map(({ rsvp, profile }) => (
            <div key={rsvp.memberId} className="li">
              <div className="row" style={{ flex: 1, minWidth: 180, flexWrap: 'nowrap' }}>
                <Avatar name={profile.firstName} photo={profile.photo} verified />
                <div className="col-s" style={{ gap: 0 }}>
                  <span className="strong">{profile.firstName}</span>
                  <span className="muted">{profile.languages.join(', ')}</span>
                  {rsvp.askStillComing && <span className="tag tag-gold">{t('notConfirmed')}</span>}
                </div>
              </div>
              {view.canCheckIn && (
                <CheckInBox
                  eventId={id}
                  memberId={rsvp.memberId}
                  name={profile.firstName}
                  arrived={!!rsvp.checkedIn}
                />
              )}
            </div>
          ))}
          {view.canCheckIn && <Note icon="shield">{t('refuseNote')}</Note>}
          <div className="row">
            {view.canCheckIn && <FinishEvent eventId={id} />}
            {/* About a woman who came, not about her own event: nobody can report herself. */}
            <Link className="btn btn-ghost" href={routes.report({ kind: 'general' })}>
              {t('reportSomeone')}
            </Link>
            {view.threadId && (
              <Link className="btn btn-ghost" href={routes.thread(view.threadId)}>
                {t('messageEveryone')}
              </Link>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
