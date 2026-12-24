'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { Note } from '@/components/Note';
import { Pattern } from '@/components/Pattern';
import { Photo } from '@/components/Photo';
import { VerifiedBadge } from '@/components/VerifiedBadge';
import {
  canRequestToBook,
  hasErrors,
  meetsHostLimit,
  validateBookingRequest,
  type BookingRequestErrors,
  type BookingRequestInput,
} from '@/lib/booking-rules';
import { formatDayMonth, stayCost } from '@/lib/listings';
import { ratingText } from '@/lib/member-stats';
import { timeZone } from '@/i18n/locales';
import { routes } from '@/lib/routes';
import { bookAction } from '@/server/actions/stays';
import type { Listing } from '@/types/listing';
import type { PublicProfile } from '@/types/member';

type Step = 'form' | 'sending' | 'sent' | 'taken' | 'failed' | 'trustedOnly';

interface Receipt {
  stayId: string;
  threadId: string;
  reference: string;
  expiresAt: string;
}

export interface RequestFormProps {
  listing: Listing;
  /** What the host will see about her: her public profile, never her ID or contact. */
  member: PublicProfile;
  defaultCheckIn: string;
  defaultCheckOut: string;
}

/** "14:05", in Istanbul time. */
function answerTime(expiresAt: string): string {
  return new Date(expiresAt).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  });
}

export function RequestForm({
  listing,
  member,
  defaultCheckIn,
  defaultCheckOut,
}: RequestFormProps) {
  const t = useTranslations('request');
  const tc = useTranslations('common');
  const root = useTranslations();
  const params = useSearchParams();
  const router = useRouter();
  const instant = listing.instantBook;
  const host = listing.host.firstName;
  const listingHref = routes.listing(listing.id);

  const [step, setStep] = useState<Step>('form');
  const [checkIn, setCheckIn] = useState(params.get('in') || defaultCheckIn);
  const [checkOut, setCheckOut] = useState(params.get('out') || defaultCheckOut);
  const [message, setMessage] = useState('');
  const [acceptRules, setAcceptRules] = useState(false);
  const [shareWithContacts, setShareWithContacts] = useState(false);
  const [errors, setErrors] = useState<BookingRequestErrors>({});
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [freeDates, setFreeDates] = useState<{ checkIn: string; checkOut: string } | null>(null);

  const cost = stayCost(listing.price, checkIn, checkOut, root);

  const input: BookingRequestInput = {
    listingId: listing.id,
    checkIn,
    checkOut,
    guests: 1,
    message,
    shareWithContacts,
    acceptRules,
  };

  async function send() {
    setStep('sending');
    try {
      const result = await bookAction(input);
      if (result.ok) {
        if (result.expiresAt) {
          setReceipt({ ...result, expiresAt: result.expiresAt });
          setStep('sent');
        } else {
          // Instant book: the stay is confirmed, so open it.
          router.push(routes.stay(result.stayId));
        }
      } else if (result.reason === 'datesTaken') {
        setFreeDates(result.freeDates);
        setStep('taken');
      } else if (result.reason === 'trustedOnly') {
        setStep('trustedOnly');
      } else if (result.reason === 'invalid') {
        setErrors(result.errors);
        setStep('form');
      } else {
        setStep('failed');
      }
    } catch {
      setStep('failed');
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = validateBookingRequest(input, listing);
    setErrors(next);
    if (!hasErrors(next)) void send();
  }

  const errorText = {
    message: errors.message && t('errors.message', { host }),
    rules: errors.rules && t('errors.rules'),
    dates:
      errors.dates &&
      (errors.dates === 'order'
        ? t('errors.dates')
        : t('errors.beforeAvailable', { date: formatDayMonth(listing.availableFrom) })),
    guests: errors.guests && t('errors.guests', { count: listing.maxGuests }),
  };

  if (!canRequestToBook(member)) {
    return (
      <div className="col-l">
        <div className="panel ivory narrow">
          <Pattern fade />
          <div className="col" style={{ gap: 16 }}>
            <span style={{ color: 'var(--accent-ink)' }}>
              <Icon name="shield" size={44} />
            </span>
            <h1 className="h3">{t('gate.title')}</h1>
            <p className="meta">{t('gate.body')}</p>
            <div className="row">
              <Link className="btn btn-teal" href={routes.verify(routes.request(listing.id))}>
                {t('gate.start')}
              </Link>
              <Link className="btn btn-ghost" href={listingHref}>
                {t('backToRoom')}
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // The host takes Trusted guests only (D-17); the server refuses the request too.
  if (step === 'trustedOnly' || !meetsHostLimit(member, listing)) {
    return (
      <div className="col-l">
        <div className="panel ivory narrow">
          <Pattern fade />
          <div className="col" style={{ gap: 16 }}>
            <span style={{ color: 'var(--accent-ink)' }}>
              <Icon name="shield" size={44} />
            </span>
            <h1 className="h3">{t('trustedGate.title', { host })}</h1>
            <p className="meta">{t('trustedGate.body', { host })}</p>
            <div className="row">
              <Link className="btn btn-teal" href={routes.search}>
                {t('trustedGate.otherRooms')}
              </Link>
              <Link className="btn btn-ghost" href={routes.trust}>
                {t('trustedGate.howTrust')}
              </Link>
              <Link className="btn btn-ghost" href={listingHref}>
                {t('backToRoom')}
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (step === 'sending') {
    return (
      <div className="col-l">
        <div className="card narrow" role="status">
          <h1 className="h3">{t('sending')}</h1>
          <div className="skel" />
          <div className="skel" style={{ width: '60%' }} />
        </div>
      </div>
    );
  }

  if (step === 'failed') {
    return (
      <div className="col-l">
        <div className="card narrow" role="alert">
          <h1 className="h3">{t('failed.title')}</h1>
          <p className="meta">{t('failed.body')}</p>
          <div className="row">
            <button type="button" className="btn btn-teal" onClick={() => void send()}>
              {t('failed.retry')}
            </button>
            <button type="button" className="btn btn-line" onClick={() => setStep('form')}>
              {t('failed.edit')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (step === 'taken' && freeDates) {
    const dates = tc('dateRange', {
      from: formatDayMonth(freeDates.checkIn),
      to: formatDayMonth(freeDates.checkOut),
    });
    return (
      <div className="col-l">
        <div className="narrow col">
          <h1 className="d2">{t('taken.title')}</h1>
          <section className="card" role="alert">
            <p>{t('taken.body', { dates })}</p>
            <div className="row">
              <button
                type="button"
                className="btn btn-teal"
                onClick={() => {
                  setCheckIn(freeDates.checkIn);
                  setCheckOut(freeDates.checkOut);
                  setFreeDates(null);
                  setStep('form');
                }}
              >
                {t('taken.choose', { dates })}
              </button>
              <Link className="btn btn-line" href={routes.search}>
                {t('taken.search')}
              </Link>
            </div>
          </section>
        </div>
      </div>
    );
  }

  if (step === 'sent' && receipt) {
    return (
      <div className="col-l">
        <div className="panel ivory narrow center">
          <Pattern fade />
          <div className="col center" style={{ gap: 18 }}>
            <VerifiedBadge label={t('sent.badge')} />
            <h1 className="h2">{t('sent.title', { host })}</h1>
            <p className="lead" style={{ textAlign: 'center' }}>
              {t('sent.deadline', { time: answerTime(receipt.expiresAt) })}
            </p>
            <div className="card" style={{ width: '100%', textAlign: 'start' }}>
              <div className="row" style={{ gap: 16, flexWrap: 'nowrap' }}>
                <Photo
                  className="ratio-sq"
                  src={listing.photo.src}
                  alt=""
                  sizes="88px"
                  style={{ width: 88, flex: 'none' }}
                />
                <div className="col-s" style={{ flex: 1 }}>
                  <span className="b">
                    {listing.title}, {listing.neighbourhood}
                  </span>
                  <span className="small">
                    {t('sent.summary', {
                      dates: tc('dateRange', {
                        from: formatDayMonth(checkIn),
                        to: formatDayMonth(checkOut),
                      }),
                      guests: tc('guestCount', { count: 1 }),
                      host,
                    })}
                  </span>
                  <span className="tag tag-gold" style={{ alignSelf: 'flex-start' }}>
                    {t('sent.status')}
                  </span>
                </div>
              </div>
              <span className="small">{t('sent.reference', { reference: receipt.reference })}</span>
            </div>
            <Note icon="coin">{tc('payDirectWarning')}</Note>
            <div className="row" style={{ justifyContent: 'center' }}>
              <Link className="btn btn-teal" href={routes.thread(receipt.threadId)}>
                <Icon name="chat" />
                {t('sent.message', { host })}
              </Link>
              <Link className="btn btn-line" href={routes.stay(receipt.stayId)}>
                {t('sent.openRequest')}
              </Link>
              <Link className="btn btn-ghost" href={routes.myStays}>
                {t('sent.myStays')}
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="col-l">
      <div className="split">
        <form className="col-l" onSubmit={handleSubmit} noValidate>
          <div className="col-s">
            <Link className="quiet link" href={listingHref}>
              <Icon name="arrowLeft" size={16} />
              {t('backToRoom')}
            </Link>
            <span className="eyebrow">{instant ? t('instant.eyebrow') : t('eyebrow')}</span>
            <h1 className="h2">{instant ? t('instant.title', { host }) : t('title', { host })}</h1>
          </div>

          <section className="card">
            <h2 className="h4">{t('yourStay')}</h2>
            <div className="g2" style={{ gap: 16 }}>
              <div className={errors.dates ? 'fld bad' : 'fld'}>
                <label htmlFor="rci">{tc('checkIn')}</label>
                <input
                  id="rci"
                  type="date"
                  value={checkIn}
                  min={listing.availableFrom}
                  onChange={(e) => setCheckIn(e.target.value)}
                />
              </div>
              <div className={errors.dates ? 'fld bad' : 'fld'}>
                <label htmlFor="rco">{tc('checkOut')}</label>
                <input
                  id="rco"
                  type="date"
                  value={checkOut}
                  min={checkIn}
                  onChange={(e) => setCheckOut(e.target.value)}
                  aria-describedby={errors.dates ? 'dates-err' : undefined}
                  aria-invalid={errors.dates ? true : undefined}
                />
              </div>
            </div>
            {errors.dates && (
              <div className="err" id="dates-err">
                {errorText.dates}
              </div>
            )}
            <div className="fld">
              <label htmlFor="rg">{tc('guests')}</label>
              <select id="rg" aria-describedby="rg-hint">
                <option>{tc('guestCount', { count: 1 })}</option>
              </select>
              {errorText.guests ? (
                <div className="err" id="rg-hint">
                  {errorText.guests}
                </div>
              ) : (
                <div className="hint" id="rg-hint">
                  {t('oneGuestOnly')}
                </div>
              )}
            </div>
          </section>

          <section className="card">
            <h2 className="h4">{t('salam')}</h2>
            <div className={errors.message ? 'fld bad' : 'fld'}>
              <label htmlFor="msg">{t('messageLabel', { host })}</label>
              <textarea
                id="msg"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t('messagePlaceholder')}
                aria-describedby="msg-n"
                aria-invalid={errors.message ? true : undefined}
              />
              {errors.message ? (
                <div className="err" id="msg-n">
                  {errorText.message}
                </div>
              ) : (
                <div className="hint" id="msg-n">
                  {instant ? t('instant.messageHint') : t('messageHint')}
                </div>
              )}
            </div>
          </section>

          <section className="card">
            <h2 className="h4">{t('hostWillSee', { host })}</h2>
            <div className="row" style={{ gap: 14 }}>
              <Avatar name={member.firstName} verified />
              <div className="col-s" style={{ gap: 0, flex: 1, minWidth: 170 }}>
                <span className="b">{member.firstName}</span>
                <span className="small">
                  {t('memberMeta', {
                    age: tc(`ageRange.${member.ageRange}`),
                    languages: member.languages.join(', '),
                  })}
                </span>
              </div>
              <VerifiedBadge
                label={tc('verified')}
                detail={
                  member.checkedOn
                    ? tc('checked', { date: formatDayMonth(member.checkedOn) })
                    : undefined
                }
              />
            </div>
            <p className="small">{t('hostWillSeeNote')}</p>
          </section>

          <section className="card">
            <h2 className="h4">{t('beforeSend')}</h2>
            <p className="meta">
              <span className="b">
                {root(`listing.cancellationTitle.${listing.cancellation}`)}.
              </span>{' '}
              {t(`cancellationSummary.${listing.cancellation}`)}
            </p>
            <label className="chk">
              <input
                type="checkbox"
                checked={acceptRules}
                onChange={(e) => setAcceptRules(e.target.checked)}
                aria-invalid={errors.rules ? true : undefined}
              />
              <span>{t('acceptRules')}</span>
            </label>
            {errors.rules && (
              <div className="err" role="alert">
                {errorText.rules}
              </div>
            )}
            <label className="chk">
              <input
                type="checkbox"
                checked={shareWithContacts}
                onChange={(e) => setShareWithContacts(e.target.checked)}
              />
              <span>{t('shareContacts')}</span>
            </label>
            <button type="submit" className="btn btn-teal btn-full">
              {instant ? t('instant.confirm') : t('send')}
            </button>
            {instant ? (
              <Note icon="check" tone="teal">
                {t('instant.note')}
              </Note>
            ) : (
              <p className="small">{t('expiryNote')}</p>
            )}
          </section>
        </form>

        <aside className="book">
          <div className="card lift">
            <Photo
              className="ratio-43"
              src={listing.photo.src}
              alt={listing.photo.alt}
              sizes="400px"
            />
            <div className="col-s">
              <span className="eyebrow">
                {listing.neighbourhood}, {listing.city}
              </span>
              <h2 className="h3">{listing.title}</h2>
              <div className="row" style={{ gap: 8 }}>
                <Avatar name={host} photo={listing.host.photo} size="sm" verified />
                <span className="meta">{tc('hostedBy', { name: host })}</span>
              </div>
              <span className="small">
                {listing.stats && `${ratingText(listing.stats.rating, root)} · `}
                {tc(`homeType.${listing.homeType}`)}
              </span>
            </div>
            <div className="divider" />
            {cost ? (
              <>
                <div className="between">
                  <span className="meta">{cost.label}</span>
                  <span className="b">{cost.total}</span>
                </div>
                <div className="between">
                  <span className="meta">{t('maskanFee')}</span>
                  <span className="b">{t('none')}</span>
                </div>
                <div className="divider" />
                <div className="between">
                  <span className="b">{t('totalPaidTo', { host })}</span>
                  <span className="price">{cost.total}</span>
                </div>
              </>
            ) : (
              <span className="small">{t('pickDates')}</span>
            )}
            <Note icon="coin">{tc('payDirectWarning')}</Note>
            <Link className="quiet link" href={routes.report({ kind: 'listing', id: listing.id })}>
              <Icon name="flag" size={16} />
              {tc('reportListing')}
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
