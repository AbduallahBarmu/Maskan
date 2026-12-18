'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type FormEvent } from 'react';
import { TextField } from '@/components/TextField';
import { timeZone } from '@/i18n/locales';
import { TOTP_DIGITS } from '@/lib/totp';
import { routes } from '@/lib/routes';
import { checkSecondStepAction } from '@/server/actions/staff-check';
import type { SecondStepCheck } from '@/server/services/staff-check';

type Failure = Exclude<SecondStepCheck, { ok: true }>;

/** The six digits from her authenticator app. Five wrong in a row lock it for 15 minutes. */
export function StaffCheckForm() {
  const t = useTranslations('staffCheck');
  const id = useId();
  const [code, setCode] = useState('');
  const [failure, setFailure] = useState<Failure | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setFailed(false);
    try {
      const result = await checkSecondStepAction(code);
      if (result.ok) {
        // A full load, so the console opens with this session's check in place.
        window.location.assign(routes.admin);
        return;
      }
      setFailure(result);
      setCode('');
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const error = !failure
    ? undefined
    : failure.error === 'wrong'
      ? t('wrong', { triesLeft: failure.triesLeft })
      : t('locked', {
          time: new Date(failure.lockedUntil).toLocaleTimeString('en-GB', {
            hour: '2-digit',
            minute: '2-digit',
            timeZone,
          }),
        });

  return (
    <form className="card" onSubmit={submit} noValidate>
      <TextField
        id={`${id}-code`}
        label={t('codeLabel')}
        hint={t('codeHint', { digits: TOTP_DIGITS })}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        inputMode="numeric"
        autoComplete="one-time-code"
        placeholder="000000"
        maxLength={TOTP_DIGITS + 2}
        error={error}
      />
      {failed && (
        <div className="err" role="alert">
          {t('failed')}
        </div>
      )}
      <button
        type="submit"
        className="btn btn-teal btn-full"
        disabled={busy || failure?.error === 'locked'}
      >
        {t('confirm')}
      </button>
    </form>
  );
}
