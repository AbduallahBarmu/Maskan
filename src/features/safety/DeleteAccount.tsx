'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { CodeForm } from '@/features/account/CodeForm';
import type { CodeCheck, ContactKind } from '@/lib/account-rules';
import { routes } from '@/lib/routes';
import { deleteAccountAction, startDeleteAccountAction } from '@/server/actions/privacy';

/** Delete with a confirm step and a one-time code; refused while stays are still to come. */
export function DeleteAccount({ hosts }: { hosts: boolean }) {
  const t = useTranslations('privacy.delete');
  const [step, setStep] = useState<'idle' | 'confirm' | 'code' | 'done'>('idle');
  const [sent, setSent] = useState<{ challengeId: string; sentTo: ContactKind } | null>(null);
  const [blocked, setBlocked] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (step !== 'idle') heading.current?.focus();
  }, [step]);

  /** Sends the code, unless stays are still to come. */
  async function confirm() {
    setBusy(true);
    setFailed(false);
    try {
      const result = await startDeleteAccountAction();
      if (result.ok) {
        setSent({ challengeId: result.challengeId, sentTo: result.sentTo });
        setStep('code');
      } else {
        setBlocked(result.count);
        setStep('idle');
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  async function verify(challengeId: string, code: string): Promise<CodeCheck> {
    const result = await deleteAccountAction(challengeId, code);
    if (result.ok) return result;
    if (result.reason === 'code') return result.check;
    // A stay was booked since the code was sent.
    setBlocked(result.count);
    setStep('idle');
    return { ok: false, error: 'expired' };
  }

  if (step === 'code' && sent) {
    return (
      <section className="card" aria-labelledby="delete-title">
        <h2
          className="t2"
          id="delete-title"
          ref={heading}
          tabIndex={-1}
          style={{ outline: 'none' }}
        >
          {t('codeTitle')}
        </h2>
        <p>{t('codeBody')}</p>
        <CodeForm
          challengeId={sent.challengeId}
          sentTo={sent.sentTo}
          verify={(code) => verify(sent.challengeId, code)}
          onVerified={() => setStep('done')}
          confirmLabel={t('confirm')}
        />
        <div>
          <button type="button" className="btn btn-line" onClick={() => setStep('idle')}>
            {t('keep')}
          </button>
        </div>
      </section>
    );
  }

  if (step === 'done') {
    return (
      <section className="card" role="status">
        <h2 className="t2" ref={heading} tabIndex={-1} style={{ outline: 'none' }}>
          {t('doneTitle')}
        </h2>
        <p>{t('doneBody')}</p>
        <div>
          {/* A full load, so the header shows the visitor menu at once. */}
          <a className="btn btn-teal" href={routes.home}>
            {t('home')}
          </a>
        </div>
      </section>
    );
  }

  return (
    <section className="card" aria-labelledby="delete-title">
      <h2
        className="t2"
        id="delete-title"
        ref={step === 'confirm' ? heading : undefined}
        tabIndex={-1}
        style={{ outline: 'none' }}
      >
        {step === 'confirm' ? t('confirmTitle') : t('title')}
      </h2>
      <p>{step === 'confirm' ? t('confirmBody') : t('body')}</p>
      {blocked !== null && (
        <div className="col-s" role="alert">
          <p className="err">{t('blocked', { count: blocked })}</p>
          <div className="row">
            <Link className="btn btn-line btn-sm" href={routes.myStays}>
              {t('myStays')}
            </Link>
            {hosts && (
              <Link className="btn btn-line btn-sm" href={routes.hosting}>
                {t('hostStays')}
              </Link>
            )}
          </div>
        </div>
      )}
      {failed && (
        <div className="err" role="alert">
          {t('failed')}
        </div>
      )}
      <div className="row">
        {step === 'confirm' ? (
          <>
            <button
              type="button"
              className="btn btn-teal"
              disabled={busy}
              onClick={() => void confirm()}
            >
              {t('sendCode')}
            </button>
            <button type="button" className="btn btn-line" onClick={() => setStep('idle')}>
              {t('keep')}
            </button>
          </>
        ) : (
          <button
            type="button"
            className="btn btn-line"
            onClick={() => {
              setBlocked(null);
              setStep('confirm');
            }}
          >
            {t('button')}
          </button>
        )}
      </div>
    </section>
  );
}
