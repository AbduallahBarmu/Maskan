import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Icon } from '@/components/Icon';
import { Note } from '@/components/Note';
import { formatDayMonth, priceParts } from '@/lib/listings';
import { routes } from '@/lib/routes';
import { threadIdForStay } from '@/server/services/messages';
import { arrivalPhase, canCancel, freeCancellationUntil, isInFreeWindow } from '@/lib/stay-rules';
import { getCurrentMember } from '@/server/services/session';
import { getStay, similarStays, type StayView } from '@/server/services/stays';
import { ArrivedButton, AnswerForm, CancelStay, WithdrawButton } from './StayActions';
import { StaySlip } from './StaySlip';
import { deadlineText } from './status';
import { TripShareCard } from '@/features/safety/TripShareCard';

/** One stay, in whatever state it is in now. Read per request: the clock matters. */
export async function StayDetail({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const now = new Date();
  const member = await getCurrentMember('traveler');
  const view = await getStay(member.id, id, now);
  if (!view) notFound();

  const t = await getTranslations('stays');
  const root = await getTranslations();
  const { stay, status, listing } = view;
  const host = listing.host.firstName;

  const back = (
    <Link className="quiet link" href={routes.myStays}>
      <Icon name="arrowLeft" size={16} />
      {t('back')}
    </Link>
  );
  const slip = <StaySlip view={view} now={now} headingLevel={2} />;
  const messageHost = (
    <Link className="btn btn-teal" href={routes.thread(threadIdForStay(stay))}>
      {t('waiting.message', { host })}
    </Link>
  );

  let title: string;
  let body: React.ReactNode;

  switch (status) {
    case 'requested':
      title = t('waiting.title', { host });
      body = (
        <>
          {slip}
          {stay.question?.answer && <p className="muted">{t('waiting.answered', { host })}</p>}
          {stay.expiresAt && (
            <p>{t('waiting.deadline', { when: deadlineText(stay.expiresAt, now, root) })}</p>
          )}
          <div className="row">
            {messageHost}
            <WithdrawButton stayId={stay.id} />
          </div>
        </>
      );
      break;

    case 'question':
      title = t('question.title', { host });
      body = (
        <>
          <section className="card">
            <div className="msg them">
              <p>{stay.question?.text}</p>
              <span>
                {new Date(stay.question?.askedAt ?? stay.sentAt).toLocaleTimeString('en-GB', {
                  hour: '2-digit',
                  minute: '2-digit',
                  timeZone: 'Europe/Istanbul',
                })}
              </span>
            </div>
            <AnswerForm stayId={stay.id} />
          </section>
          <p className="muted">{t('question.clock')}</p>
          {slip}
          <div className="row">
            <WithdrawButton stayId={stay.id} />
          </div>
        </>
      );
      break;

    case 'confirmed': {
      const phase = arrivalPhase(stay, now);
      title =
        phase === 'arrived'
          ? t('arrival.arrivedTitle')
          : phase === 'dayBefore'
            ? t('arrival.dayBeforeTitle')
            : phase === 'arrivalDay'
              ? t('arrival.arrivalDayTitle')
              : t('confirmed.title');
      const freeUntil = freeCancellationUntil(stay.checkIn, listing.cancellation);
      const policyLine = t(
        isInFreeWindow(stay.checkIn, listing.cancellation, now) ? 'cancel.free' : 'cancel.late',
        {
          policy: t(`cancel.policy.${listing.cancellation}`),
          date: formatDayMonth(freeUntil, 'en', 'long'),
        },
      );
      body = (
        <>
          {phase === 'arrived' ? (
            <section className="card">
              <p>{stay.shareWithContacts ? t('arrival.contactsTold') : t('arrival.enjoy')}</p>
              <p>{t('arrival.reportNote')}</p>
              <div>
                <Link
                  className="btn btn-line"
                  href={routes.report({ kind: 'listing', id: stay.listingId })}
                >
                  {t('arrival.reportUrgent')}
                </Link>
              </div>
            </section>
          ) : (
            (phase === 'dayBefore' || phase === 'arrivalDay') && (
              <section className="card">
                <p className="strong">{view.address}</p>
                <ul className="facts" style={{ gridTemplateColumns: 'minmax(0,1fr)' }}>
                  <li className="fact">
                    <i>
                      <Icon name="clock" size={18} />
                    </i>
                    <span>{t('arrival.tellHost', { host })}</span>
                  </li>
                  <li className="fact">
                    <i>
                      <Icon name="chat" size={18} />
                    </i>
                    <span>{t('arrival.keepChat')}</span>
                  </li>
                  <li className="fact">
                    <i>
                      <Icon name="shield" size={18} />
                    </i>
                    <span>{t('arrival.emergency')}</span>
                  </li>
                </ul>
                <div className="row">
                  <Link className="btn btn-line" href={routes.thread(threadIdForStay(stay))}>
                    {t('arrival.sendTime')}
                  </Link>
                  <ArrivedButton stayId={stay.id} />
                </div>
              </section>
            )
          )}
          {slip}
          <section className="card">
            <h2 className="t2">{t('confirmed.address')}</h2>
            <p>
              <span className="strong">{view.address}</span>
            </p>
            <p className="hint">{t('confirmed.addressNote', { host })}</p>
            <div className="row">
              {view.address && (
                <a
                  className="btn btn-line"
                  href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(view.address)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t('confirmed.openMaps')}
                </a>
              )}
              {messageHost}
            </div>
          </section>
          <section className="card">
            <h2 className="t2">{t('confirmed.payment')}</h2>
            <Note icon="coin">{t('confirmed.paymentBody', { host })}</Note>
          </section>
          <TripShareCard memberId={member.id} kind="stay" subjectId={stay.id} now={now} />
          <section className="card">
            <h2 className="t2">{t('confirmed.staySafe')}</h2>
            <div className="row">
              <Link
                className="btn btn-line"
                href={routes.report({ kind: 'listing', id: stay.listingId })}
              >
                {t('confirmed.report')}
              </Link>
            </div>
            {canCancel(stay, now) && (
              <div className="row">
                <CancelStay stayId={stay.id} host={host} policyLine={policyLine} />
              </div>
            )}
          </section>
        </>
      );
      break;
    }

    case 'completed':
      title = t('completed.title', { host });
      body = (
        <>
          {slip}
          <p>{t('completed.body')}</p>
          <div className="row">
            <Link
              className="btn btn-teal"
              href={routes.writeReview('stay', stay.id, listing.host.memberId)}
            >
              {t('completed.review')}
            </Link>
          </div>
        </>
      );
      break;

    case 'withdrawn':
      title = t('withdrawn.title');
      body = (
        <>
          {slip}
          <p>{t('withdrawn.body', { host })}</p>
          <div className="row">
            <Link className="btn btn-line" href={routes.search}>
              {t('cancelledByGuest.searchAgain')}
            </Link>
          </div>
        </>
      );
      break;

    case 'cancelledByGuest':
      title = t('cancelledByGuest.title');
      body = (
        <>
          {slip}
          <p>{t('cancelledByGuest.body', { host })}</p>
          <div className="row">
            <Link className="btn btn-teal" href={routes.search}>
              {t('cancelledByGuest.searchAgain')}
            </Link>
          </div>
        </>
      );
      break;

    case 'cancelledByHost':
      title = t('cancelledByHost.title', { host });
      body = (
        <>
          {slip}
          <p>{t('cancelledByHost.body')}</p>
          <div className="row">
            <Link
              className="btn btn-line"
              href={routes.report({ kind: 'listing', id: stay.listingId })}
            >
              {t('cancelledByHost.report')}
            </Link>
          </div>
          <SimilarStays view={view} />
        </>
      );
      break;

    case 'cancelledByMaskan':
      title = t('cancelledByMaskan.title');
      body = (
        <>
          {slip}
          <p>{t('cancelledByMaskan.body')}</p>
          <SimilarStays view={view} />
        </>
      );
      break;

    case 'declined':
      title = t('declined.title', { host });
      body = (
        <>
          {slip}
          <p>{t('declined.body')}</p>
          <SimilarStays view={view} />
        </>
      );
      break;

    case 'expired':
      title = t('expired.title');
      body = (
        <>
          {slip}
          <p>{t('expired.body', { host })}</p>
          <div className="row">
            <Link className="btn btn-teal" href={routes.request(listing.id)}>
              {t('expired.askAgain')}
            </Link>
          </div>
          <SimilarStays view={view} />
        </>
      );
      break;
  }

  return (
    <div className="col-l">
      <div className="narrow col">
        {back}
        <h1 className="d2">{title}</h1>
        {body}
      </div>
    </div>
  );
}

/** Other rooms for the same dates, after a decline, expiry or host cancellation. */
async function SimilarStays({ view }: { view: StayView }) {
  const t = await getTranslations('stays.similar');
  const tc = await getTranslations('common');
  const root = await getTranslations();
  const listings = await similarStays(view.stay);
  if (listings.length === 0) return null;
  const query = `?in=${view.stay.checkIn}&out=${view.stay.checkOut}`;
  return (
    <section className="card">
      <h2 className="t2">{t('title')}</h2>
      {listings.map((listing) => {
        const price = priceParts(listing.price, root);
        return (
          <div key={listing.id} className="li">
            <div className="row" style={{ flex: 1, minWidth: 200, flexWrap: 'nowrap' }}>
              <span className="av" role="img" aria-label={listing.title}>
                <span aria-hidden="true">{listing.title.charAt(0)}</span>
              </span>
              <div className="col-s" style={{ gap: 0 }}>
                <span className="strong">{listing.title}</span>
                <span className="muted">
                  {t('meta', {
                    area: listing.neighbourhood,
                    price:
                      listing.price.amount === null
                        ? price.amount
                        : `${price.amount} ${price.unit}`,
                    homeType: listing.instantBook
                      ? t('instant')
                      : tc(`homeType.${listing.homeType}`).toLowerCase(),
                  })}
                </span>
              </div>
            </div>
            <Link className="btn btn-line btn-sm" href={`${routes.listing(listing.id)}${query}`}>
              {t('view')}
            </Link>
          </div>
        );
      })}
    </section>
  );
}
