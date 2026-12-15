'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/Badge';
import { MockHint } from '@/components/MockHint';
import { Note } from '@/components/Note';
import { TextField } from '@/components/TextField';
import { Toast } from '@/components/Toast';
import { VerifiedBadge } from '@/components/VerifiedBadge';
import { routes, safeNextPath } from '@/lib/routes';
import {
  sendAppealAction,
  submitIdPhotoAction,
  submitSelfieAction,
} from '@/server/actions/verification';
import type { RejectionReason } from '@/server/services/verification';
import { Facts } from './Facts';
import { FlowStep } from './FlowStep';
import { photoInfo, PhotoButton } from './PhotoButton';
import { SIGN_UP_STEPS } from './SignUpFlow';

type Step =
  | 'id'
  | 'unreadable'
  | 'selfie'
  | 'checking'
  | 'failed'
  | 'verified'
  | 'pending'
  | 'rejected'
  | 'appealed';

/** ID cards are 85.6 × 54 mm. */
const ID_CARD_SHAPE = { aspectRatio: '1.586' } as const;

/** The ID check is step 5 of sign up: the ID photo, then the live selfie. */
const CHECK_STEP = { current: 5, total: SIGN_UP_STEPS };

/** Shows the photo she just took, so she can see why it was refused. */
function usePreview(file: File | null) {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  return url;
}

export function VerifyFlow() {
  const t = useTranslations('verify');
  const tc = useTranslations('common');
  const next = safeNextPath(useSearchParams().get('next'));

  const [step, setStep] = useState<Step>('id');
  const [busy, setBusy] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [checkId, setCheckId] = useState<string | null>(null);
  const [badPhoto, setBadPhoto] = useState<File | null>(null);
  const [selfie, setSelfie] = useState<File | null>(null);
  const [womanReviewer, setWomanReviewer] = useState(false);
  const [reason, setReason] = useState<RejectionReason>('expired');
  const [note, setNote] = useState('');
  const [retry, setRetry] = useState<() => void>(() => () => setStep('id'));
  const preview = usePreview(badPhoto);

  async function sendId(file: File) {
    setBusy(true);
    setFileError(null);
    try {
      const result = await submitIdPhotoAction(photoInfo(file));
      if (result.ok) {
        setCheckId(result.checkId);
        setStep('selfie');
      } else if (result.error === 'unreadable') {
        setBadPhoto(file);
        setStep('unreadable');
      } else {
        setFileError(t(`fileErrors.${result.error}`));
      }
    } catch {
      setRetry(() => () => void sendId(file));
      setStep('failed');
    } finally {
      setBusy(false);
    }
  }

  async function sendSelfie(file: File) {
    if (!checkId) return setStep('id');
    setSelfie(file);
    setStep('checking');
    try {
      const outcome = await submitSelfieAction(checkId, photoInfo(file), womanReviewer);
      if (outcome.status === 'error') {
        if (outcome.error === 'noIdPhoto') return setStep('id');
        setFileError(t(`fileErrors.${outcome.error === 'tooLarge' ? 'tooLarge' : 'notImage'}`));
        return setStep('selfie');
      }
      if (outcome.status === 'rejected') setReason(outcome.reason);
      setStep(outcome.status);
    } catch {
      setRetry(() => () => void sendSelfie(file));
      setStep('failed');
    }
  }

  async function appeal() {
    setBusy(true);
    try {
      await sendAppealAction(note);
      setStep('appealed');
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
            {fileError && (
              <div className="err" role="alert">
                {fileError}
              </div>
            )}
            <MockHint>{tc('mockHint', { hint: t('mock') })}</MockHint>
            <PhotoButton capture="environment" onPick={(f) => void sendId(f)} disabled={busy}>
              {t('takePhoto')}
            </PhotoButton>
            <Link className="btn btn-ghost" href={next ?? routes.memberHome}>
              {t('later')}
            </Link>
          </section>
        </FlowStep>
      );

    case 'unreadable':
      return (
        <FlowStep key="unreadable" title={t('unreadableTitle')} step={CHECK_STEP}>
          <section className="card">
            <p>{t('unreadableBody')}</p>
            <div className="photo ratio" style={{ ...ID_CARD_SHAPE, overflow: 'hidden' }}>
              {preview ? (
                // A local preview of her own photo; next/image cannot load blob URLs.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={preview}
                  alt={t('unreadablePhoto')}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                t('unreadablePhoto')
              )}
            </div>
            <PhotoButton capture="environment" onPick={(f) => void sendId(f)} disabled={busy}>
              {t('takeAgain')}
            </PhotoButton>
          </section>
        </FlowStep>
      );

    case 'selfie':
      return (
        <FlowStep key="selfie" title={t('selfieTitle')} step={CHECK_STEP}>
          <section className="card">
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
            {fileError && (
              <div className="err" role="alert">
                {fileError}
              </div>
            )}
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
                className="btn btn-ghost"
                style={{ alignSelf: 'flex-start', paddingInline: 0 }}
                onClick={() => setWomanReviewer(true)}
              >
                {t('womanReviewer')}
              </button>
            )}
          </section>
        </FlowStep>
      );

    case 'checking':
      return (
        <FlowStep key="checking" title={t('checkingTitle')}>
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
              <button
                type="button"
                className="btn btn-teal"
                onClick={() => (selfie && checkId ? void sendSelfie(selfie) : retry())}
              >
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
            <VerifiedBadge label={tc('verified')} detail={t('verifiedBadge')} />
            <p>{t('verifiedBody')}</p>
            <Link className="btn btn-teal btn-full" href={next ?? routes.joinProfile}>
              {next ? t('continueNext') : t('finishProfile')}
            </Link>
          </section>
        </FlowStep>
      );

    case 'pending':
      return (
        <FlowStep key="pending" title={t('pendingTitle')}>
          <section className="card">
            <VerifiedBadge tier="pending" label={tc('pending')} detail={t('pendingBadge')} />
            <p>{t('pendingBody')}</p>
            <p>{t('pendingWait')}</p>
            <div className="row">
              <Link className="btn btn-teal" href={routes.search}>
                {t('browse')}
              </Link>
            </div>
          </section>
        </FlowStep>
      );

    case 'rejected':
      return (
        <FlowStep key="rejected" title={t('rejectedTitle')}>
          <section className="card">
            <VerifiedBadge tier="pending" label={t('rejectedBadge')} detail={t('rejectedWhen')} />
            <p>
              <span className="strong">{t('reasonLabel')}</span> {t(`reasons.${reason}`)}
            </p>
            <p>{t('rejectedBody')}</p>
            <TextField
              multiline
              id="appeal-note"
              label={t('noteLabel')}
              placeholder={t('notePlaceholder')}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <div className="row">
              <button
                type="button"
                className="btn btn-teal"
                onClick={() => {
                  setCheckId(null);
                  setSelfie(null);
                  setStep('id');
                }}
              >
                {t('newId')}
              </button>
              <button
                type="button"
                className="btn btn-line"
                onClick={() => void appeal()}
                disabled={busy}
              >
                {t('appeal')}
              </button>
            </div>
          </section>
        </FlowStep>
      );

    case 'appealed':
      return (
        <FlowStep key="appealed" title={t('appealedTitle')}>
          <Toast message={t('appealedToast')} />
          <section className="card">
            <p>{t('appealedBody')}</p>
            <span>
              <Badge tone="proposal">{t('proposedTime')}</Badge>
            </span>
            <Link className="btn btn-teal" href={routes.search}>
              {t('browse')}
            </Link>
          </section>
        </FlowStep>
      );
  }
}
