'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { Note } from '@/components/Note';
import { Pattern } from '@/components/Pattern';
import { Photo } from '@/components/Photo';
import { VerifiedBadge } from '@/components/VerifiedBadge';
import type { Member } from '@/data/session';
import { sendBookingRequest, type BookingRequestReceipt } from '@/lib/bookings';
import { formatDayMonth, nightsBetween, stayCost } from '@/lib/listings';
import { routes } from '@/lib/routes';
import type { Listing } from '@/types/listing';

type Step = 'form' | 'sending' | 'sent' | 'failed';

interface FieldErrors {
  message?: string;
  rules?: string;
  dates?: string;
}

export interface RequestFormProps {
  listing: Listing;
  member: Member;
  homeTypeLabel: string;
  cancellationTitle: string;
  cancellationSummary: string;
  defaultCheckIn: string;
  defaultCheckOut: string;
}

function answerDeadline(expiresAt: string): string {
  const time = new Date(expiresAt).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `tomorrow, ${time}`;
}

export function RequestForm({
  listing,
  member,
  homeTypeLabel,
  cancellationTitle,
  cancellationSummary,
  defaultCheckIn,
  defaultCheckOut,
}: RequestFormProps) {
  const params = useSearchParams();
  const host = listing.host.firstName;
  const listingHref = routes.listing(listing.id);

  const [step, setStep] = useState<Step>('form');
  const [checkIn, setCheckIn] = useState(params.get('in') || defaultCheckIn);
  const [checkOut, setCheckOut] = useState(params.get('out') || defaultCheckOut);
  const [message, setMessage] = useState('');
  const [acceptRules, setAcceptRules] = useState(false);
  const [shareWithContacts, setShareWithContacts] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [receipt, setReceipt] = useState<BookingRequestReceipt | null>(null);

  const cost = stayCost(listing.price, checkIn, checkOut);

  async function send() {
    setStep('sending');
    try {
      const result = await sendBookingRequest({
        listingId: listing.id,
        checkIn,
        checkOut,
        guests: 1,
        message,
        shareWithContacts,
      });
      setReceipt(result);
      setStep('sent');
    } catch {
      setStep('failed');
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: FieldErrors = {};
    if (!message.trim())
      next.message = `Write a short message. ${host} reads it before she answers.`;
    if (!acceptRules) next.rules = 'Tick the box to accept the rules.';
    if (nightsBetween(checkIn, checkOut) === 0) next.dates = 'Check out must be after check in.';
    setErrors(next);
    if (Object.keys(next).length === 0) void send();
  }

  if (member.tier === 'pending') {
    return (
      <div className="col-l">
        <div className="panel ivory narrow">
          <Pattern fade />
          <div className="col" style={{ gap: 16 }}>
            <span style={{ color: 'var(--teal)' }}>
              <Icon name="shield" size={44} />
            </span>
            <h1 className="h3">Check your identity first</h1>
            <p className="meta">
              Hosts open their homes only to verified women. It takes a few minutes, and we bring
              you back to this room.
            </p>
            <div className="row">
              <Link className="btn btn-teal" href={routes.verify}>
                Start the check
              </Link>
              <Link className="btn btn-ghost" href={listingHref}>
                Back to the room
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
          <h1 className="h3">Sending your request…</h1>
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
          <h1 className="h3">Your request was not sent</h1>
          <p className="meta">
            Your dates and message are saved. Check your connection and send again.
          </p>
          <div className="row">
            <button type="button" className="btn btn-teal" onClick={() => void send()}>
              Send again
            </button>
            <button type="button" className="btn btn-line" onClick={() => setStep('form')}>
              Edit request
            </button>
          </div>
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
            <VerifiedBadge label="Request sent" />
            <h1 className="h2">Waiting for {host}</h1>
            <p className="lead" style={{ textAlign: 'center' }}>
              She has until {answerDeadline(receipt.expiresAt)}, to answer. We will email and text
              you.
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
                    {formatDayMonth(checkIn)} to {formatDayMonth(checkOut)} · 1 guest · {host}
                  </span>
                  <span className="tag tag-gold" style={{ alignSelf: 'flex-start' }}>
                    Requested · 24 hours left
                  </span>
                </div>
              </div>
              <span className="small">Reference {receipt.reference}</span>
            </div>
            <Note icon="coin">
              You pay your host directly. Maskan never takes payment. Do not pay before she accepts.
            </Note>
            <div className="row" style={{ justifyContent: 'center' }}>
              <Link className="btn btn-teal" href={routes.messages}>
                <Icon name="chat" />
                Message {host}
              </Link>
              <Link className="btn btn-line" href={routes.trips}>
                See my stays
              </Link>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setReceipt(null);
                  setStep('form');
                }}
              >
                Withdraw request
              </button>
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
              Back to the room
            </Link>
            <span className="eyebrow">Step 1 of 1 · takes 2 minutes</span>
            <h1 className="h2">Request to stay with {host}</h1>
          </div>

          <section className="card">
            <h2 className="h4">Your stay</h2>
            <div className="g2" style={{ gap: 16 }}>
              <div className={errors.dates ? 'fld bad' : 'fld'}>
                <label htmlFor="rci">Check in</label>
                <input
                  id="rci"
                  type="date"
                  value={checkIn}
                  min={listing.availableFrom}
                  onChange={(e) => setCheckIn(e.target.value)}
                />
              </div>
              <div className={errors.dates ? 'fld bad' : 'fld'}>
                <label htmlFor="rco">Check out</label>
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
                {errors.dates}
              </div>
            )}
            <div className="fld">
              <label htmlFor="rg">Guests</label>
              <select id="rg" aria-describedby="rg-hint">
                <option>1 guest</option>
              </select>
              <div className="hint" id="rg-hint">
                One guest only in this room
              </div>
            </div>
          </section>

          <section className="card">
            <h2 className="h4">Say salam</h2>
            <div className={errors.message ? 'fld bad' : 'fld'}>
              <label htmlFor="msg">Message to {host}</label>
              <textarea
                id="msg"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Salam, I am starting a Turkish course in January…"
                aria-describedby="msg-n"
                aria-invalid={errors.message ? true : undefined}
              />
              {errors.message ? (
                <div className="err" id="msg-n">
                  {errors.message}
                </div>
              ) : (
                <div className="hint" id="msg-n">
                  Say who you are, why you are coming and when you arrive.
                </div>
              )}
            </div>
          </section>

          <section className="card">
            <h2 className="h4">What {host} will see</h2>
            <div className="row" style={{ gap: 14 }}>
              <Avatar name={member.firstName} verified />
              <div className="col-s" style={{ gap: 0, flex: 1, minWidth: 170 }}>
                <span className="b">{member.firstName}</span>
                <span className="small">
                  Age {member.ageRange} · {member.languages}
                </span>
              </div>
              <VerifiedBadge
                label="Verified"
                detail={`Checked ${formatDayMonth(member.checkedOn)}`}
              />
            </div>
            <p className="small">Also your reviews and past stays. Never your ID.</p>
          </section>

          <section className="card">
            <h2 className="h4">Before you send</h2>
            <p className="meta">
              <span className="b">{cancellationTitle}.</span> {cancellationSummary}
            </p>
            <label className="chk">
              <input
                type="checkbox"
                checked={acceptRules}
                onChange={(e) => setAcceptRules(e.target.checked)}
                aria-invalid={errors.rules ? true : undefined}
              />
              <span>I accept the house rules and the cancellation policy</span>
            </label>
            {errors.rules && (
              <div className="err" role="alert">
                {errors.rules}
              </div>
            )}
            <label className="chk">
              <input
                type="checkbox"
                checked={shareWithContacts}
                onChange={(e) => setShareWithContacts(e.target.checked)}
              />
              <span>Share this stay with my trusted contacts (they see city and dates)</span>
            </label>
            <button type="submit" className="btn btn-teal btn-full">
              Send request
            </button>
            <p className="small">
              The request expires if she does not answer in 24 hours. Cancelling before she accepts
              costs nothing.
            </p>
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
                <span className="meta">Hosted by {host}</span>
              </div>
              <span className="small">[rating] · [n] reviews · {homeTypeLabel}</span>
            </div>
            <div className="divider" />
            {cost ? (
              <>
                <div className="between">
                  <span className="meta">{cost.label}</span>
                  <span className="b">{cost.total}</span>
                </div>
                <div className="between">
                  <span className="meta">Maskan fee</span>
                  <span className="b">None</span>
                </div>
                <div className="divider" />
                <div className="between">
                  <span className="b">Total, paid to {host}</span>
                  <span className="price">{cost.total}</span>
                </div>
              </>
            ) : (
              <span className="small">Pick your dates to see the total.</span>
            )}
            <Note icon="coin">
              You pay your host directly. Maskan never takes payment. Do not pay before she accepts.
            </Note>
            <Link className="quiet link" href={routes.report}>
              <Icon name="flag" size={16} />
              Report this listing
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
