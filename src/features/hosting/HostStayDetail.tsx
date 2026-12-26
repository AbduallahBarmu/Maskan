import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { Note } from '@/components/Note';
import { VerifiedBadge } from '@/components/VerifiedBadge';
import { StaySlip } from '@/features/stays/StaySlip';
import { statusTag } from '@/features/stays/status';
import { formatDayMonth } from '@/lib/listings';
import { formatAverage } from '@/lib/member-stats';
import { routes } from '@/lib/routes';
import { threadIdForStay } from '@/server/services/messages';
import { isoDay } from '@/lib/stay-rules';
import { getHostListings, getHostStay, type HostStayView } from '@/server/services/hosting';
import { getRatings } from '@/server/services/reviews';
import { getHostingMember } from '@/server/services/session';
import { HostCancel, PauseButton, RequestAnswer } from './HostActions';

const memberSince = new Intl.DateTimeFormat('en-GB', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const weekdayName = new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' });

/** A request or stay from the host's side, in whatever state it is now. */
export async function HostStayDetail({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const now = new Date();
  const host = await getHostingMember();
  const view = await getHostStay(host.id, id, now);
  if (!view) notFound();

  const t = await getTranslations('hosting.request');
  const root = await getTranslations();
  const { stay, status, guest } = view;
  const name = guest.firstName;
  const when =
    stay.confirmedAt && isoDay(new Date(stay.confirmedAt)) === isoDay(now)
      ? root('stays.today')
      : formatDayMonth((stay.confirmedAt ?? stay.sentAt).slice(0, 10));
  const hostTag =
    status === 'confirmed'
      ? { label: t('tags.accepted', { when }), tone: 'teal' as const }
      : status === 'declined' || status === 'cancelledByHost' || status === 'cancelledByGuest'
        ? { label: t(`tags.${status}`), tone: 'plain' as const }
        : statusTag(view, now, root);
  const slip = (
    <StaySlip view={view} now={now} headingLevel={2} tag={hostTag} hostLabel={t('you')} />
  );
  const back = (
    <Link className="quiet link" href={routes.hosting}>
      <Icon name="arrowLeft" size={16} />
      {t('back')}
    </Link>
  );

  let title: string;
  let body: React.ReactNode;

  switch (status) {
    case 'requested':
      title = t('title', { guest: name });
      body = (
        <>
          {slip}
          <GuestCard view={view} />
          <section className="card">
            <h2 className="t2">{t('herMessage')}</h2>
            <div className="msg them">
              <p>{stay.message}</p>
            </div>
            {stay.question?.answer && (
              <>
                <p className="lbl">{t('yourQuestion')}</p>
                <div className="msg me">
                  <p>{stay.question.text}</p>
                </div>
                <p className="lbl">{t('herAnswer')}</p>
                <div className="msg them">
                  <p>{stay.question.answer}</p>
                </div>
              </>
            )}
          </section>
          {stay.heldForReport && <Note icon="shield">{t('heldNote')}</Note>}
          <RequestAnswer stayId={stay.id} guest={name} held={!!stay.heldForReport} />
        </>
      );
      break;

    case 'question':
      title = t('waitingAnswer', { guest: name });
      body = (
        <>
          <section className="card">
            <div className="msg me">
              <p>{stay.question?.text}</p>
            </div>
            <p className="hint">{t('askNote')}</p>
            <div className="row">
              <Link className="btn btn-teal" href={routes.thread(threadIdForStay(stay))}>
                {t('openChat')}
              </Link>
            </div>
          </section>
          {slip}
          <GuestCard view={view} />
        </>
      );
      break;

    case 'confirmed': {
      const arriving = isoDay(now) < stay.checkIn;
      title = arriving ? t('acceptedTitle', { guest: name }) : t('stayTitle', { guest: name });
      body = (
        <>
          {arriving && <p className="lead">{t('acceptedBody', { guest: name })}</p>}
          {slip}
          <Note icon="coin">{t('payInChat')}</Note>
          <div className="row">
            <Link className="btn btn-teal" href={routes.thread(threadIdForStay(stay))}>
              {t('messageGuest', { guest: name })}
            </Link>
            {isoDay(now) < stay.checkOut && (
              <HostCancel
                stayId={stay.id}
                guest={name}
                arrives={weekdayName.format(new Date(`${stay.checkIn}T00:00:00Z`))}
              />
            )}
          </div>
          <GuestCard view={view} />
        </>
      );
      break;
    }

    case 'declined':
      title = t('declinedTitle');
      body = (
        <>
          {slip}
          <p>{t('declinedBody', { guest: name })}</p>
          {stay.declineReason === 'safety' && (
            <div>
              <Link className="btn btn-line" href={routes.report({ kind: 'member', id: guest.id })}>
                {t('openReport')}
              </Link>
            </div>
          )}
        </>
      );
      break;

    case 'expired': {
      const own = (await getHostListings(host.id)).find((l) => l.listingId === stay.listingId);
      title = t('expiredTitle');
      body = (
        <>
          {slip}
          <p>{t('expiredBody', { guest: name })}</p>
          {own?.state === 'live' && (
            <div className="row">
              <PauseButton hostListingId={own.id} paused={false} label={t('pause')} />
            </div>
          )}
        </>
      );
      break;
    }

    case 'cancelledByHost':
      title = t('cancelledTitle');
      body = (
        <>
          {slip}
          <p>{t('cancelledBody', { guest: name })}</p>
        </>
      );
      break;

    case 'cancelledByMaskan':
      title = t('maskanCancelledTitle');
      body = (
        <>
          {slip}
          <p>{t('maskanCancelledBody', { guest: name })}</p>
        </>
      );
      break;

    case 'withdrawn':
      title = t('withdrawnTitle', { guest: name });
      body = slip;
      break;

    case 'cancelledByGuest':
      title = t('guestCancelledTitle', { guest: name });
      body = slip;
      break;

    case 'completed':
      title = t('completedTitle', { guest: name });
      body = slip;
      break;
  }

  return (
    <div className="col-l">
      <div className="narrow col">
        {back}
        <h1 className="d2">{title}</h1>
        {body}
        {status !== 'requested' && status !== 'question' && status !== 'confirmed' && (
          <div>
            <Link className="btn btn-line" href={routes.hosting}>
              {t('back')}
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

/** The guest's public profile, as the host sees it before answering. */
async function GuestCard({ view: { guest: g } }: { view: HostStayView }) {
  const t = await getTranslations('hosting.request');
  const tc = await getTranslations('common');
  const rating = (await getRatings(new Date())).about(g.id, 'guest');
  return (
    <section className="card">
      <h2 className="t2">{t('whoSheIs')}</h2>
      <div className="row">
        <Avatar name={g.firstName} photo={g.photo} verified={g.tier !== 'pending'} />
        <div className="col-s" style={{ flex: 1, minWidth: 200 }}>
          <span className="strong">{g.firstName}</span>
          <span className="muted">
            {t('meta', {
              age: tc(`ageRange.${g.ageRange}`),
              languages: g.languages.join(', '),
              since: memberSince.format(new Date(g.memberSince)),
            })}
          </span>
        </div>
        <VerifiedBadge
          tier={g.tier}
          label={tc('verified')}
          detail={g.checkedOn ? tc('checked', { date: formatDayMonth(g.checkedOn) }) : undefined}
        />
      </div>
      <p className="small">
        {t('facts', { stays: g.completedStays })}
        {rating.average !== null &&
          ` · ${t('rated', { average: formatAverage(rating.average), count: rating.count })}`}
      </p>
      {g.bio && <p>{g.bio}</p>}
      <div className="row">
        <Link className="btn btn-line btn-sm" href={routes.member(g.id)}>
          {t('viewProfile')}
        </Link>
        <Link className="btn btn-ghost btn-sm" href={routes.report({ kind: 'member', id: g.id })}>
          {t('report')}
        </Link>
      </div>
    </section>
  );
}
