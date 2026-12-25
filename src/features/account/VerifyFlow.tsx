'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Note } from '@/components/Note';
import { TextField } from '@/components/TextField';
import { Toast } from '@/components/Toast';
import { VerifiedBadge } from '@/components/VerifiedBadge';
import { routes, safeNextPath } from '@/lib/routes';
import {
  appealIdCheckAction,
  startIdUploadAction,
  submitIdCheckAction,
} from '@/server/actions/verification';
import type { CheckState } from '@/server/services/verification';
import type { UploadTarget } from '@/server/storage/types';
import { Facts } from './Facts';
import { FlowStep } from './FlowStep';
import { PhotoButton } from './PhotoButton';
import { SIGN_UP_STEPS } from './SignUpFlow';

type Step =
  | 'id'
  | 'selfie'
  | 'sending'
  | 'failed'
  | 'verified'
  | 'waiting'
  | 'newSelfie'
  | 'rejected'
  | 'appealed';

/** ID cards are 85.6 × 54 mm. */
const ID_CARD_SHAPE = { aspectRatio: '1.586' } as const;

/** The ID check is step 5 of sign up: the ID photo, then the live selfie. */
const CHECK_STEP = { current: 5, total: SIGN_UP_STEPS };

/** Sends one picture to the address the server gave; true when it arrived. */
async function put(target: UploadTarget, file: File): Promise<boolean> {
  try {
    const res = await fetch(target.url, { method: 'PUT', headers: target.headers, body: file });
    return res.ok;
  } catch {
    return false;
  }
}

/** Where she starts: her latest check, read on the server. */
const FIRST_STEP: Record<CheckState['kind'], Step> = {
  start: 'id',
  verified: 'verified',
  waiting: 'waiting',
  newSelfie: 'newSelfie',
  rejected: 'rejected',
  appealed: 'appealed',
};

/**
 * The ID check: her ID photo, then a live selfie. A person on our team checks every ID for
 * now (no ID service yet, D-6), so she waits for the result; it shows here and under
 * Account > Verification.
 */
export function VerifyFlow({ initial }: { initial: CheckState }) {
  const t = useTranslations('verify');
  const tc = useTranslations('common');
  const next = safeNextPath(useSearchParams().get('next'));

  const [step, setStep] = useState<Step>(FIRST_STEP[initial.kind]);
  const [busy, setBusy] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [checkId, setCheckId] = useState<string | null>(
    initial.kind === 'newSelfie' ? initial.checkId : null,
  );
  const [womanReviewer, setWomanReviewer] = useState(false);
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState(false);
  const [retry, setRetry] = useState<() => void>(() => () => setStep('id'));

  async function sendId(file: File) {
    setBusy(true);
    setFileError(null);
    try {
      const start = await startIdUploadAction('id', { type: file.type, size: file.size });
      if (!start.ok) {
        if (start.reason === 'notAllowed') return setStep('waiting');
        return setFileError(t(`fileErrors.${start.reason}`));
      }
      if (!(await put(start.target, file))) {
        setRetry(() => () => void sendId(file));
        return setStep('failed');
      }
      setCheckId(start.checkId);
      setStep('selfie');
    } catch {
      setRetry(() => () => void sendId(file));
      setStep('failed');
    } finally {
      setBusy(false);
    }
  }

  async function sendSelfie(file: File) {
    if (!checkId) return setStep('id');
    const back = step;
    setFileError(null);
    setStep('sending');
    try {
      const start = await startIdUploadAction(
        'selfie',
        { type: file.type, size: file.size },
        checkId,
      );
      if (!start.ok) {
        if (start.reason === 'notAllowed') return setStep('id');
        setFileError(t(`fileErrors.${start.reason}`));
        return setStep(back);
      }
      const sent = (await put(start.target, file)) && (await submitIdCheckAction(checkId));
      if (!sent) {
        setRetry(() => () => void sendSelfie(file));
        return setStep('failed');
      }
      if (!sent.ok) {
        if (sent.reason !== 'notImage') return setStep('id');
        setFileError(t('fileErrors.notImage'));
        return setStep(back);
      }
      setStep('waiting');
    } catch {
      setRetry(() => () => void sendSelfie(file));
      setStep('failed');
    }
  }

  async function appeal() {
    if (!note.trim()) return setNoteError(true);
    setBusy(true);
    try {
      const result = await appealIdCheckAction(note);
      setStep(result.ok ? 'appealed' : 'id');
    } catch {
      setRetry(() => () => setStep('rejected'));
      setStep('failed');
    } finally {
      setBusy(false);
    }
  }

  const privacyNote = (
    <Note icon="lock" tone="teal">
      {t('private')}
    </Note>
  );
  const fileErrorBox = fileError && (
    <div className="err" role="alert">
      {fileError}
    </div>
  );

  switch (step) {
    case 'id':
      return (
        <FlowStep key="id" title={t('idTitle')} step={CHECK_STEP}>
          <section className="card">
            <p>{t('idBody')}</p>
            <div className="photo ratio" style={ID_CARD_SHAPE}>
              {t('idPhoto')}
            </div>
            <Facts
              items={[
                { icon: 'check', text: t('idTips.corners') },
                { icon: 'check', text: t('idTips.glare') },
                { icon: 'check', text: t('idTips.sharp') },
              ]}
            />
            {privacyNote}
            {fileErrorBox}
            <PhotoButton capture="environment" onPick={(f) => void sendId(f)} disabled={busy}>
              {t('takePhoto')}
            </PhotoButton>
            <Link className="btn btn-ghost" href={next ?? routes.home}>
              {t('later')}
            </Link>
          </section>
        </FlowStep>
      );

    case 'selfie':
    case 'newSelfie':
      return (
        <FlowStep
          key={step}
          title={t(step === 'selfie' ? 'selfieTitle' : 'newSelfieTitle')}
          step={step === 'selfie' ? CHECK_STEP : undefined}
        >
          <section className="card">
            {step === 'newSelfie' && initial.kind === 'newSelfie' && initial.message && (
              <Note icon="shield" tone="teal">
                <span className="strong">{t('fromTeam')}</span> {initial.message}
              </Note>
            )}
            <p>{t('selfieBody')}</p>
            <div
              className="photo ratio"
              style={{
                borderRadius: 999,
                aspectRatio: 1,
                width: '100%',
                maxWidth: 280,
                marginInline: 'auto',
              }}
            >
              {t('camera')}
            </div>
            {privacyNote}
            {fileErrorBox}
            <PhotoButton capture="user" onPick={(f) => void sendSelfie(f)}>
              {t('startSelfie')}
            </PhotoButton>
            {womanReviewer ? (
              <p className="hint" role="status">
                {t('womanReviewerAsked')}
              </p>
            ) : (
              <button
                type="button"
                className="btn btn-ghost btn-wrap"
                style={{ alignSelf: 'flex-start', paddingInline: 0 }}
                onClick={() => setWomanReviewer(true)}
              >
                {t('womanReviewer')}
              </button>
            )}
          </section>
        </FlowStep>
      );

    case 'sending':
      return (
        <FlowStep key="sending" title={t('checkingTitle')}>
          <div className="card" role="status" aria-busy="true">
            <div className="skel" />
            <div className="skel" style={{ width: '60%' }} />
            <p>{t('checkingBody')}</p>
          </div>
        </FlowStep>
      );

    case 'failed':
      return (
        <FlowStep key="failed" title={t('failedTitle')}>
          <div className="card" role="alert">
            <p>{t('failedBody')}</p>
            <div>
              <button type="button" className="btn btn-teal" onClick={() => retry()}>
                {t('uploadAgain')}
              </button>
            </div>
          </div>
        </FlowStep>
      );

    case 'verified':
      return (
        <FlowStep key="verified" title={t('verifiedTitle')}>
          <section className="card">
            <VerifiedBadge label={tc('verified')} />
            <p>{t('verifiedBody')}</p>
            <Link className="btn btn-teal btn-full" href={next ?? routes.home}>
              {next ? t('continueNext') : t('home')}
            </Link>
          </section>
        </FlowStep>
      );

    case 'waiting':
      return (
        <FlowStep key="waiting" title={t('pendingTitle')}>
          <section className="card">
            <VerifiedBadge tier="pending" label={tc('pending')} detail={t('pendingBadge')} />
            <p>{t('pendingBody')}</p>
            <p>{t('pendingWait')}</p>
            <div className="row">
              <Link className="btn btn-teal" href={next ?? routes.joinProfile}>
                {next ? t('continueNext') : t('finishProfile')}
              </Link>
              <Link className="btn btn-ghost" href={routes.search}>
                {t('browse')}
              </Link>
            </div>
          </section>
        </FlowStep>
      );

    case 'rejected': {
      const rejected = initial.kind === 'rejected' ? initial : null;
      return (
        <FlowStep key="rejected" title={t('rejectedTitle')}>
          <section className="card">
            <VerifiedBadge tier="pending" label={t('rejectedBadge')} />
            {rejected && (
              <p>
                <span className="strong">{t('reasonLabel')}</span> {t(`reasons.${rejected.reason}`)}
              </p>
            )}
            {rejected?.message && (
              <Note icon="shield" tone="teal">
                <span className="strong">{t('fromTeam')}</span> {rejected.message}
              </Note>
            )}
            <p>{t(rejected?.canAppeal ? 'rejectedBody' : 'rejectedFinal')}</p>
            {rejected?.canAppeal && (
              <TextField
                multiline
                id="appeal-note"
                label={t('noteLabel')}
                placeholder={t('notePlaceholder')}
                value={note}
                error={noteError ? t('noteRequired') : undefined}
                onChange={(e) => {
                  setNote(e.target.value);
                  setNoteError(false);
                }}
              />
            )}
            <div className="row">
              <button type="button" className="btn btn-teal" onClick={() => setStep('id')}>
                {t('newId')}
              </button>
              {rejected?.canAppeal && (
                <button
                  type="button"
                  className="btn btn-line"
                  onClick={() => void appeal()}
                  disabled={busy}
                >
                  {t('appeal')}
                </button>
              )}
            </div>
          </section>
        </FlowStep>
      );
    }

    case 'appealed':
      return (
        <FlowStep key="appealed" title={t('appealedTitle')}>
          {initial.kind !== 'appealed' && <Toast message={t('appealedToast')} />}
          <section className="card">
            <p>{t('appealedBody')}</p>
            <Link className="btn btn-teal" href={routes.search}>
              {t('browse')}
            </Link>
          </section>
        </FlowStep>
      );
  }
}
