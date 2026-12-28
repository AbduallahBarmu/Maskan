'use client';

import { useTranslations } from 'next-intl';
import { useState, useTransition, type FormEvent } from 'react';
import { BottomSheet } from '@/components/BottomSheet';
import { PushButton } from '@/components/PushButton';
import { slab } from '@/components/SlabButton';
import { FlyButton } from '@/components/FlyButton';
import { TextField } from '@/components/TextField';
import {
  answerQuestionAction,
  arrivedAction,
  cancelAction,
  withdrawAction,
} from '@/server/actions/stays';

/**
 * Buttons that change a stay. Each action revalidates the page, so the new status
 * renders from the server: these components keep only "sending" and error state.
 */

function useStayAction() {
  const t = useTranslations('stays');
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  function run(action: () => Promise<{ ok: boolean }>) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (!result.ok) setError(t('failed'));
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

export function WithdrawButton({ stayId }: { stayId: string }) {
  const t = useTranslations('stays.waiting');
  const { pending, run, errorLine } = useStayAction();
  return (
    <>
      <button
        type="button"
        className={slab('red')}
        disabled={pending}
        onClick={() => run(() => withdrawAction(stayId))}
      >
        {t('withdraw')}
      </button>
      {errorLine}
    </>
  );
}

export function AnswerForm({ stayId }: { stayId: string }) {
  const t = useTranslations('stays.question');
  const { pending, run, errorLine } = useStayAction();
  const [answer, setAnswer] = useState('');
  const [empty, setEmpty] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!answer.trim()) return setEmpty(true);
    setEmpty(false);
    run(() => answerQuestionAction(stayId, answer));
  }

  return (
    <form className="col" onSubmit={submit} noValidate>
      <TextField
        id="stay-answer"
        label={t('answerLabel')}
        placeholder={t('placeholder')}
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        error={empty ? t('empty') : undefined}
      />
      {errorLine}
      <div>
        <FlyButton label={t('send')} long disabled={pending} />
      </div>
    </form>
  );
}

export interface CancelStayProps {
  stayId: string;
  host: string;
  /** Worked out on the server: the policy line, inside or outside the free window. */
  policyLine: string;
}

export function CancelStay({ stayId, host, policyLine }: CancelStayProps) {
  const t = useTranslations('stays.cancel');
  const tc = useTranslations('common');
  const tconf = useTranslations('stays.confirmed');
  const { pending, run, errorLine } = useStayAction();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');

  return (
    <>
      <PushButton small color="red" label={tconf('cancel')} onClick={() => setOpen(true)} />
      <BottomSheet
        open={open}
        onClose={() => setOpen(false)}
        title={t('title')}
        closeLabel={tc('close')}
        footer={
          <div className="row">
            <PushButton
              small
              color="red"
              label={t('confirm')}
              disabled={pending}
              onClick={() => run(() => cancelAction(stayId, note))}
            />
            <button type="button" className="btn btn-line" onClick={() => setOpen(false)}>
              {t('keep')}
            </button>
          </div>
        }
      >
        <div className="col">
          <p>{policyLine}</p>
          <p>{t('refund', { host })}</p>
          <TextField
            multiline
            id="cancel-note"
            label={t('noteLabel', { host })}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          {errorLine}
        </div>
      </BottomSheet>
    </>
  );
}

export function ArrivedButton({ stayId }: { stayId: string }) {
  const t = useTranslations('stays.arrival');
  const { pending, run, errorLine } = useStayAction();
  return (
    <>
      <button
        type="button"
        className="btn btn-teal"
        disabled={pending}
        onClick={() => run(() => arrivedAction(stayId))}
      >
        {t('arrived')}
      </button>
      {errorLine}
    </>
  );
}
