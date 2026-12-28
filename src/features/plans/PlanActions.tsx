'use client';

import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { ActionButton, ConfirmButton } from '@/components/ConfirmButton';
import { FlyButton } from '@/components/FlyButton';
import { TextField } from '@/components/TextField';
import {
  answerJoinAction,
  askToJoinAction,
  cancelPlanAction,
  leavePlanAction,
  removeMemberAction,
  setCohostAction,
} from '@/server/actions/plans';
import { MemberMenu } from './MemberMenu';

/** "Ask to join" opens a short message; sending it shows "Request sent". */
export function AskToJoin({
  planId,
  poster,
  again,
}: {
  planId: string;
  poster: string;
  again?: boolean;
}) {
  const t = useTranslations('plans.detail');
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await askToJoinAction(planId, message);
      if (!result.ok) {
        const known = result.reason === 'notVerified' || result.reason === 'turnedOff';
        setError(t(known ? (result.reason as 'notVerified') : 'failed'));
      }
    } catch {
      setError(t('failed'));
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <div>
        <button type="button" className="btn btn-teal" onClick={() => setOpen(true)}>
          {again ? t('askAgain') : t('ask')}
        </button>
      </div>
    );
  }
  return (
    <form className="col" onSubmit={send} noValidate>
      <h2 className="t2">{t('askTitle')}</h2>
      <TextField
        multiline
        id="join-message"
        label={t('askLabel', { name: poster })}
        placeholder={t('askPlaceholder')}
        value={message}
        maxLength={500}
        onChange={(e) => setMessage(e.target.value)}
      />
      {error && (
        <div className="err" role="alert">
          {error}
        </div>
      )}
      <div className="row">
        <FlyButton label={t('send')} long disabled={busy} />
        <button type="button" className="btn btn-danger" onClick={() => setOpen(false)}>
          {t('cancel')}
        </button>
      </div>
    </form>
  );
}

export function LeavePlan({ planId }: { planId: string }) {
  const t = useTranslations('plans.detail');
  const tm = useTranslations('plans.manage');
  return (
    <ConfirmButton
      label={t('leave')}
      title={t('leaveConfirm')}
      confirmLabel={t('leave')}
      keepLabel={tm('keep')}
      failedLabel={t('failed')}
      action={() => leavePlanAction(planId)}
    />
  );
}

export function AnswerRequest({
  planId,
  memberId,
  name,
  canAccept,
}: {
  planId: string;
  memberId: string;
  name: string;
  /** Not while a moderator checks the post. */
  canAccept: boolean;
}) {
  const t = useTranslations('plans.manage');
  const failed = useTranslations('plans.detail')('failed');
  return (
    <div className="row" style={{ gap: 8 }}>
      {canAccept && (
        <ActionButton
          className="btn btn-teal btn-sm"
          label={t('accept')}
          ariaLabel={`${t('accept')}: ${name}`}
          failedLabel={failed}
          action={() => answerJoinAction(planId, memberId, 'accept')}
        />
      )}
      <ActionButton
        className="btn btn-line btn-sm"
        label={t('decline')}
        ariaLabel={`${t('decline')}: ${name}`}
        failedLabel={failed}
        action={() => answerJoinAction(planId, memberId, 'decline')}
      />
    </div>
  );
}

export function MemberControls({
  planId,
  memberId,
  name,
  cohost,
  isPoster,
}: {
  planId: string;
  memberId: string;
  name: string;
  cohost: boolean;
  /** Only the poster chooses co-hosts and removes them. */
  isPoster: boolean;
}) {
  const t = useTranslations('plans.manage');
  const failed = useTranslations('plans.detail')('failed');
  if (!isPoster && cohost) return null;
  return (
    <MemberMenu label={t('manageMember', { name })}>
      {isPoster && (
        <ActionButton
          className="btn btn-ghost btn-sm"
          label={cohost ? t('unmakeCohost') : t('makeCohost')}
          ariaLabel={`${cohost ? t('unmakeCohost') : t('makeCohost')}: ${name}`}
          failedLabel={failed}
          action={() => setCohostAction(planId, memberId, !cohost)}
        />
      )}
      <ActionButton
        className="btn btn-ghost btn-sm"
        label={t('remove')}
        ariaLabel={`${t('remove')}: ${name}`}
        failedLabel={failed}
        action={() => removeMemberAction(planId, memberId)}
      />
    </MemberMenu>
  );
}

export function CancelPlan({ planId }: { planId: string }) {
  const t = useTranslations('plans.manage');
  const failed = useTranslations('plans.detail')('failed');
  return (
    <ConfirmButton
      className="btn btn-danger"
      confirmClassName="btn btn-danger"
      label={t('cancelPlan')}
      title={t('cancelConfirm')}
      confirmLabel={t('cancelPlan')}
      keepLabel={t('keep')}
      failedLabel={failed}
      action={() => cancelPlanAction(planId)}
    />
  );
}
