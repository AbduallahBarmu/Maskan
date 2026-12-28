'use client';

import { useTranslations } from 'next-intl';
import { useState, useTransition, type FormEvent } from 'react';
import { BottomSheet } from '@/components/BottomSheet';
import { FlyButton } from '@/components/FlyButton';
import { TextField } from '@/components/TextField';
import {
  acceptAction,
  askAction,
  declineAction,
  hostCancelAction,
  removeListingAction,
  setPausedAction,
} from '@/server/actions/hosting';
import type { DeclineReason, HostCancelReason } from '@/types/stay';

/**
 * Host buttons. Each action revalidates the page, so the new state renders from the
 * server; these keep only "sending", the open sheet and error state.
 */
function useHostAction() {
  const t = useTranslations('hosting.request');
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  function run(action: () => Promise<{ ok: boolean }>, onDone?: () => void) {
    setError(null);
    start(async () => {
      try {
        const result = await action();
        if (result.ok) onDone?.();
        else setError(t('failed'));
      } catch {
        setError(t('failed'));
      }
    });
  }
  const errorLine = error && (
    <div className="err" role="alert">
      {error}
    </div>
  );
  return { pending, run, errorLine };
}

/** A set of radio-like options, as chips. */
function ChoiceGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  error,
}: {
  label: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T | null;
  onChange: (value: T) => void;
  error?: string;
}) {
  return (
    <div className="col-s" role="radiogroup" aria-label={label}>
      <span className="lbl">{label}</span>
      <div className="row">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            className={value === option.value ? 'chip on' : 'chip'}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      {error && (
        <div className="err" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}

/** Accept, ask or decline. A request held for her report can only be declined. */
export function RequestAnswer({
  stayId,
  guest,
  held = false,
}: {
  stayId: string;
  guest: string;
  held?: boolean;
}) {
  const t = useTranslations('hosting.request');
  const tc = useTranslations('common');
  const { pending, run, errorLine } = useHostAction();
  const [mode, setMode] = useState<'answer' | 'ask'>('answer');
  const [question, setQuestion] = useState('');
  const [questionEmpty, setQuestionEmpty] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState<DeclineReason | null>(null);
  const [reasonMissing, setReasonMissing] = useState(false);

  function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!question.trim()) return setQuestionEmpty(true);
    setQuestionEmpty(false);
    run(() => askAction(stayId, question));
  }

  const reasons: DeclineReason[] = ['datesTaken', 'tooLong', 'notFit', 'safety'];

  return (
    <section className="card">
      {mode === 'ask' ? (
        <form className="col" onSubmit={ask} noValidate>
          <TextField
            multiline
            id="host-question"
            label={t('askLabel', { guest })}
            placeholder={t('askPlaceholder')}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            error={questionEmpty ? t('askEmpty') : undefined}
          />
          <p className="hint">{t('askNote')}</p>
          <div className="row">
            <FlyButton label={t('askSend')} long disabled={pending} />
            <button type="button" className="btn btn-ghost" onClick={() => setMode('answer')}>
              {t('goBack')}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="row">
            {!held && (
              <button
                type="button"
                className="btn btn-teal"
                disabled={pending}
                onClick={() => run(() => acceptAction(stayId))}
              >
                {t('accept')}
              </button>
            )}
            {!held && (
              <button type="button" className="btn btn-line" onClick={() => setMode('ask')}>
                {t('ask')}
              </button>
            )}
            <button type="button" className="btn btn-ghost" onClick={() => setDeclining(true)}>
              {t('decline')}
            </button>
          </div>
          <p className="hint">{t('noAnswer')}</p>
        </>
      )}
      {errorLine}

      <BottomSheet
        open={declining}
        onClose={() => setDeclining(false)}
        title={t('declineTitle')}
        closeLabel={tc('close')}
        footer={
          <div className="row">
            <button
              type="button"
              className="btn btn-teal"
              disabled={pending}
              onClick={() => {
                if (!reason) return setReasonMissing(true);
                run(
                  () => declineAction(stayId, reason),
                  () => setDeclining(false),
                );
              }}
            >
              {t('declineSend')}
            </button>
            <button type="button" className="btn btn-line" onClick={() => setDeclining(false)}>
              {t('goBack')}
            </button>
          </div>
        }
      >
        <div className="col">
          <ChoiceGroup
            label={t('reason')}
            options={reasons.map((value) => ({ value, label: t(`reasons.${value}`) }))}
            value={reason}
            onChange={(value) => {
              setReason(value);
              setReasonMissing(false);
            }}
            error={reasonMissing ? t('reasonRequired') : undefined}
          />
          <p className="hint">
            {reason === 'safety' ? t('safetyNote') : t('declineNote', { guest })}
          </p>
          {errorLine}
        </div>
      </BottomSheet>
    </section>
  );
}

export function HostCancel({
  stayId,
  guest,
  arrives,
}: {
  stayId: string;
  guest: string;
  /** "Saturday", worked out on the server. */
  arrives: string;
}) {
  const t = useTranslations('hosting.request');
  const tc = useTranslations('common');
  const { pending, run, errorLine } = useHostAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<HostCancelReason | null>(null);
  const [reasonMissing, setReasonMissing] = useState(false);
  const [note, setNote] = useState('');
  const reasons: HostCancelReason[] = ['ill', 'unavailable', 'safety'];

  return (
    <>
      <button type="button" className="btn btn-danger" onClick={() => setOpen(true)}>
        {t('cancelSend')}
      </button>
      <BottomSheet
        open={open}
        onClose={() => setOpen(false)}
        title={t('cancelTitle', { guest })}
        closeLabel={tc('close')}
        footer={
          <div className="row">
            <button
              type="button"
              className="btn btn-danger"
              disabled={pending}
              onClick={() => {
                if (!reason) return setReasonMissing(true);
                run(
                  () => hostCancelAction(stayId, reason, note),
                  () => setOpen(false),
                );
              }}
            >
              {t('cancelSend')}
            </button>
            <button type="button" className="btn btn-line" onClick={() => setOpen(false)}>
              {t('keep')}
            </button>
          </div>
        }
      >
        <div className="col">
          <p>{t('cancelBody', { date: arrives })}</p>
          <ChoiceGroup
            label={t('reason')}
            options={reasons.map((value) => ({ value, label: t(`cancelReasons.${value}`) }))}
            value={reason}
            onChange={(value) => {
              setReason(value);
              setReasonMissing(false);
            }}
            error={reasonMissing ? t('reasonRequired') : undefined}
          />
          {reason === 'safety' && <p className="hint">{t('cancelSafety')}</p>}
          <TextField
            multiline
            id="host-cancel-note"
            label={t('cancelNote', { guest })}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          {errorLine}
        </div>
      </BottomSheet>
    </>
  );
}

export function PauseButton({
  hostListingId,
  paused,
  label,
}: {
  hostListingId: string;
  paused: boolean;
  label: string;
}) {
  const { pending, run, errorLine } = useHostAction();
  return (
    <>
      <button
        type="button"
        className="btn btn-line"
        disabled={pending}
        onClick={() => run(() => setPausedAction(hostListingId, !paused))}
      >
        {label}
      </button>
      {errorLine}
    </>
  );
}

/**
 * Removes a listing for good, after she confirms. Refused while a stay or a request on it
 * is still to come.
 */
export function RemoveListing({ hostListingId }: { hostListingId: string }) {
  const t = useTranslations('hosting.listings');
  const tr = useTranslations('hosting.request');
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  function remove() {
    setError(null);
    start(async () => {
      try {
        const result = await removeListingAction(hostListingId);
        if (result.ok) return;
        setAsking(false);
        setError(
          result.reason === 'staysBooked'
            ? t('removeBooked', { count: result.count ?? 1 })
            : result.reason === 'underReview'
              ? t('removeUnderReview')
              : tr('failed'),
        );
      } catch {
        setError(tr('failed'));
      }
    });
  }
  return (
    <>
      {asking ? (
        <div className="row" role="group" aria-label={t('removeConfirm')}>
          <span>{t('removeConfirm')}</span>
          <button type="button" className="btn btn-line" disabled={pending} onClick={remove}>
            {t('removeYes')}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setAsking(false)}>
            {t('removeNo')}
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="btn btn-ghost"
          style={{ alignSelf: 'flex-start', marginInlineStart: -14 }}
          onClick={() => setAsking(true)}
        >
          {t('remove')}
        </button>
      )}
      {error && (
        <div className="err" role="alert">
          {error}
        </div>
      )}
    </>
  );
}
