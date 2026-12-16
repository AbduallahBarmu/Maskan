'use client';

import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { ActionButton, ConfirmButton } from '@/components/ConfirmButton';
import { MockHint } from '@/components/MockHint';
import {
  answerRsvpAction,
  cancelEventAction,
  cancelRsvpAction,
  checkInAction,
  finishEventAction,
  mockModerateEventAction,
  rsvpAction,
} from '@/server/actions/events';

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
                  setError(result.reason === 'notVerified' ? t('notVerified') : t('failed'));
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

/** Leave the waitlist, or withdraw a request: nothing to lose, so no question. */
export function WithdrawRsvp({ eventId, label }: { eventId: string; label: string }) {
  const t = useTranslations('events.detail');
  return (
    <div>
      <ActionButton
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

export function ModerateEvent({ eventId }: { eventId: string }) {
  const t = useTranslations('events.detail');
  const tc = useTranslations('common');
  return (
    <div className="col-s">
      <MockHint>{tc('mockHint', { hint: t('mockModerate') })}</MockHint>
      <div className="row">
        <ActionButton
          className="btn btn-line btn-sm"
          label={t('approve')}
          failedLabel={t('failed')}
          action={() => mockModerateEventAction(eventId, 'approve')}
        />
        <ActionButton
          className="btn btn-line btn-sm"
          label={t('reject')}
          failedLabel={t('failed')}
          action={() => mockModerateEventAction(eventId, 'reject')}
        />
      </div>
    </div>
  );
}

export function AnswerRsvp({
  eventId,
  memberId,
  name,
}: {
  eventId: string;
  memberId: string;
  name: string;
}) {
  const t = useTranslations('events.attendees');
  const failed = useTranslations('events.detail')('failed');
  return (
    <div className="row" style={{ gap: 8 }}>
      <ActionButton
        className="btn btn-teal btn-sm"
        label={t('accept')}
        ariaLabel={`${t('accept')}: ${name}`}
        failedLabel={failed}
        action={() => answerRsvpAction(eventId, memberId, 'accept')}
      />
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
      <input
        type="checkbox"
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

/** "Tell me when one is added". Saved with notifications in Phase 6. */
export function TellMe() {
  const t = useTranslations('events');
  const [done, setDone] = useState(false);
  return done ? (
    <span role="status">{t('toldYou')}</span>
  ) : (
    <button type="button" className="btn btn-teal" onClick={() => setDone(true)}>
      {t('tellMe')}
    </button>
  );
}
