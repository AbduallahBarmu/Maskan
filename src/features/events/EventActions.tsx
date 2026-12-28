'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { Checkbox } from '@/components/Checkbox';
import { ActionButton, ConfirmButton } from '@/components/ConfirmButton';
import {
  answerRsvpAction,
  cancelEventAction,
  cancelRsvpAction,
  checkInAction,
  finishEventAction,
  rsvpAction,
  stillComingAction,
} from '@/server/actions/events';
import { routes } from '@/lib/routes';
import { tellMeAction } from '@/server/actions/alerts';

/** "I am coming", "Ask to come" or "Join the waitlist": the server decides which. */
export function RsvpButton({ eventId, label }: { eventId: string; label: string }) {
  const t = useTranslations('events.detail');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="col-s">
      <div>
        <button
          type="button"
          className="btn btn-teal"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setError(null);
              try {
                const result = await rsvpAction(eventId);
                if (!result.ok) {
                  const known = result.reason === 'notVerified' || result.reason === 'turnedOff';
                  setError(t(known ? (result.reason as 'notVerified') : 'failed'));
                }
              } catch {
                setError(t('failed'));
              }
            })
          }
        >
          {label}
        </button>
      </div>
      {error && (
        <div className="err" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}

/** "I cannot come": asks first, because her place goes to the next woman. */
export function CannotCome({ eventId }: { eventId: string }) {
  const t = useTranslations('events.detail');
  return (
    <ConfirmButton
      className="btn btn-danger"
      confirmClassName="btn btn-danger"
      label={t('cannotCome')}
      title={t('cannotCome')}
      body={t('cannotConfirm')}
      confirmLabel={t('giveUp')}
      keepLabel={t('keepIt')}
      failedLabel={t('failed')}
      action={() => cancelRsvpAction(eventId)}
    />
  );
}

/** "Yes, I am still coming", after the organizer changed the time or place. */
export function StillComing({ eventId }: { eventId: string }) {
  const t = useTranslations('events.detail');
  return (
    <ActionButton
      className="btn btn-teal"
      label={t('stillComingYes')}
      failedLabel={t('failed')}
      action={() => stillComingAction(eventId)}
    />
  );
}

/** Leave the waitlist, or withdraw a request: nothing to lose, so no question. */
export function WithdrawRsvp({ eventId, label }: { eventId: string; label: string }) {
  const t = useTranslations('events.detail');
  return (
    <div>
      <ActionButton
        className="btn btn-danger"
        label={label}
        failedLabel={t('failed')}
        action={() => cancelRsvpAction(eventId)}
      />
    </div>
  );
}

export function CancelEvent({ eventId }: { eventId: string }) {
  const t = useTranslations('events.detail');
  return (
    <ConfirmButton
      className="btn btn-danger"
      confirmClassName="btn btn-danger"
      label={t('cancelEvent')}
      title={t('cancelEvent')}
      body={t('cancelConfirm')}
      confirmLabel={t('cancelEvent')}
      keepLabel={t('keepEvent')}
      failedLabel={t('failed')}
      action={() => cancelEventAction(eventId)}
    />
  );
}

export function AnswerRsvp({
  eventId,
  memberId,
  name,
  canAccept,
}: {
  eventId: string;
  memberId: string;
  name: string;
  /** Not while a moderator checks the post. */
  canAccept: boolean;
}) {
  const t = useTranslations('events.attendees');
  const failed = useTranslations('events.detail')('failed');
  return (
    <div className="row" style={{ gap: 8 }}>
      {canAccept && (
        <ActionButton
          className="btn btn-teal btn-sm"
          label={t('accept')}
          ariaLabel={`${t('accept')}: ${name}`}
          failedLabel={failed}
          action={() => answerRsvpAction(eventId, memberId, 'accept')}
        />
      )}
      <ActionButton
        className="btn btn-line btn-sm"
        label={t('decline')}
        ariaLabel={`${t('decline')}: ${name}`}
        failedLabel={failed}
        action={() => answerRsvpAction(eventId, memberId, 'decline')}
      />
    </div>
  );
}

/** A tick per woman; saved as soon as it changes. */
export function CheckInBox({
  eventId,
  memberId,
  name,
  arrived,
}: {
  eventId: string;
  memberId: string;
  name: string;
  arrived: boolean;
}) {
  const t = useTranslations('events.attendees');
  const failedLabel = useTranslations('events.detail')('failed');
  const [checked, setChecked] = useState(arrived);
  const [failed, setFailed] = useState(false);
  return (
    <label className="chk">
      <Checkbox
        checked={checked}
        aria-label={`${t('arrived')}: ${name}`}
        onChange={async (e) => {
          const next = e.target.checked;
          setChecked(next);
          setFailed(false);
          try {
            if (!(await checkInAction(eventId, memberId, next)).ok) throw new Error();
          } catch {
            setChecked(!next);
            setFailed(true);
          }
        }}
      />
      <span>{t('arrived')}</span>
      {failed && (
        <span className="err" role="alert">
          {failedLabel}
        </span>
      )}
    </label>
  );
}

export function FinishEvent({ eventId }: { eventId: string }) {
  const t = useTranslations('events.attendees');
  const td = useTranslations('events.detail');
  return (
    <ConfirmButton
      className="btn btn-teal"
      label={t('finish')}
      title={t('finish')}
      body={t('finishConfirm')}
      confirmLabel={t('finish')}
      keepLabel={td('keepEvent')}
      failedLabel={td('failed')}
      action={() => finishEventAction(eventId)}
    />
  );
}

/**
 * "Tell me when one is added": saved to her account, which shows new events. Visitors sign
 * in first.
 */
export function TellMe({ told, signedIn }: { told: boolean; signedIn: boolean }) {
  const t = useTranslations('events');
  const [done, setDone] = useState(told);
  const [failed, setFailed] = useState(false);
  if (!signedIn) {
    return (
      <Link
        className="btn btn-teal"
        href={`${routes.signIn}?${new URLSearchParams({ next: routes.events })}`}
      >
        {t('tellMe')}
      </Link>
    );
  }
  if (done) return <span role="status">{t('toldYou')}</span>;
  return (
    <>
      <button
        type="button"
        className="btn btn-teal"
        onClick={() => {
          setFailed(false);
          tellMeAction('event', '')
            .then((result) => (result.ok ? setDone(true) : setFailed(true)))
            .catch(() => setFailed(true));
        }}
      >
        {t('tellMe')}
      </button>
      {failed && (
        <span role="alert" className="err">
          {t('tellMeFailed')}
        </span>
      )}
    </>
  );
}
