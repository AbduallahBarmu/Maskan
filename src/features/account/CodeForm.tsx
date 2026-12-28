'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type FormEvent } from 'react';
import { MockHint } from '@/components/MockHint';
import { FormFoot } from '@/components/FormFoot';
import { FormSheet } from '@/components/FormSheet';
import { TextField } from '@/components/TextField';
import { CODE_LENGTH, type CodeCheck, type ContactKind } from '@/lib/account-rules';
import { timeZone } from '@/i18n/locales';
import { resendCodeAction, verifyCodeAction } from '@/server/actions/auth';

export interface CodeFormProps {
  challengeId: string;
  sentTo: ContactKind;
  onVerified: () => void;
  /** "Change my number": back to the step where she typed it. Left out: no such button. */
  onChangeContact?: () => void;
  /** Checks the code; signing in by default. */
  verify?: (code: string) => Promise<CodeCheck>;
  /** The button's words; "Confirm" by default. */
  confirmLabel?: string;
}

type Failure = Exclude<CodeCheck, { ok: true }>;

/** Six-digit code: wrong, expired and locked states, and "Send a new code". */
export function CodeForm({
  challengeId,
  sentTo,
  onVerified,
  onChangeContact,
  verify = (code) => verifyCodeAction(challengeId, code),
  confirmLabel,
}: CodeFormProps) {
  const t = useTranslations('auth.code');
  const ta = useTranslations('auth');
  const tc = useTranslations('common');
  const id = useId();
  const [code, setCode] = useState('');
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setStatus('');
    try {
      const result = await verify(code);
      if (result.ok) onVerified();
      else setFailure(result);
    } catch {
      setStatus(ta('failed'));
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setBusy(true);
    try {
      const sent = await resendCodeAction(challengeId);
      if (sent) {
        setFailure(null);
        setCode('');
        setStatus(t('resent'));
      }
    } catch {
      setStatus(ta('failed'));
    } finally {
      setBusy(false);
    }
  }

  function errorText(f: Failure): string {
    switch (f.error) {
      case 'format':
        return t('errors.format', { length: CODE_LENGTH });
      case 'wrong':
        return t('errors.wrong', { triesLeft: f.triesLeft });
      case 'expired':
        return t('errors.expired');
      case 'locked':
        return t('errors.locked', {
          time: new Date(f.lockedUntil).toLocaleTimeString('en-GB', {
            hour: '2-digit',
            minute: '2-digit',
            timeZone,
          }),
        });
    }
  }

  const locked = failure?.error === 'locked';

  return (
    <form className="fm" onSubmit={submit} noValidate>
      <FormSheet>
        <div className="fm-col">
          <p>
            {sentTo === 'phone'
              ? t('sentPhone', { length: CODE_LENGTH })
              : t('sentEmail', { length: CODE_LENGTH })}
          </p>
          <TextField
            id={`${id}-code`}
            label={t('label')}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="000000"
            maxLength={CODE_LENGTH + 2}
            error={failure ? errorText(failure) : undefined}
          />
          <MockHint>{tc('mockHint', { hint: t('mock') })}</MockHint>
          <div className="row fm-links">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => void resend()}
              disabled={busy || locked}
            >
              {t('resend')}
            </button>
            {onChangeContact && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={onChangeContact}>
                {sentTo === 'phone' ? t('change') : t('changeEmail')}
              </button>
            )}
          </div>
        </div>
        <FormFoot
          extra={
            <p className="small" role="status">
              {status}
            </p>
          }
        >
          <button type="submit" className="btn btn-teal" disabled={busy || locked}>
            {confirmLabel ?? t('confirm')}
          </button>
        </FormFoot>
      </FormSheet>
    </form>
  );
}
