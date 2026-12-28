'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { MockHint } from '@/components/MockHint';
import { FormFoot } from '@/components/FormFoot';
import { FormSheet } from '@/components/FormSheet';
import { TextField } from '@/components/TextField';
import { contactKind } from '@/lib/account-rules';
import { routes, safeNextPath } from '@/lib/routes';
import { sendSignInCodeAction, signInAction } from '@/server/actions/auth';
import type { CodeSent } from '@/server/services/auth';
import { CodeForm } from './CodeForm';
import { FlowStep } from './FlowStep';
import { timeZone } from '@/i18n/locales';

/** Sign in with a password, or with a one-time code instead. */
export function SignInFlow() {
  const t = useTranslations('auth');
  const tc = useTranslations('common');
  const router = useRouter();
  const [contact, setContact] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [contactError, setContactError] = useState<string | null>(null);
  const [code, setCode] = useState<CodeSent | null>(null);
  const [busy, setBusy] = useState(false);

  // Back to the page that asked her to sign in, if any. Otherwise reload sign in: the
  // proxy sends a signed-in account on to where it starts (homeFor: members to the main
  // page, staff to the admin console), so that choice is made in one place.
  const signedIn = () => {
    const next = safeNextPath(new URLSearchParams(window.location.search).get('next'));
    router.push(next ?? routes.signIn);
    router.refresh();
  };

  const clock = (iso: string) =>
    new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setContactError(null);
    setBusy(true);
    try {
      const result = await signInAction(contact, password);
      if (result.ok) signedIn();
      else if (result.error === 'paused')
        setError(t('signIn.paused', { time: clock(result.until) }));
      else setError(t('signIn.wrong'));
    } catch {
      setError(t('failed'));
    } finally {
      setBusy(false);
    }
  }

  async function sendCode() {
    setError(null);
    if (!contactKind(contact)) {
      setContactError(
        contact.trim() ? t('signUp.errors.contactInvalid') : t('signIn.contactFirst'),
      );
      return;
    }
    setContactError(null);
    setBusy(true);
    try {
      const result = await sendSignInCodeAction(contact, 'signIn');
      if ('error' in result) setContactError(t('signUp.errors.contactInvalid'));
      else setCode(result);
    } catch {
      setError(t('failed'));
    } finally {
      setBusy(false);
    }
  }

  if (code) {
    return (
      <FlowStep key="code" title={t('code.title')}>
        <CodeForm
          challengeId={code.challengeId}
          sentTo={code.sentTo}
          onVerified={signedIn}
          onChangeContact={() => setCode(null)}
        />
      </FlowStep>
    );
  }

  return (
    <FlowStep key="sign-in" title={t('signIn.title')}>
      <form className="fm" onSubmit={submit} noValidate>
        <FormSheet>
          <div className="fm-col">
            <TextField
              id="si-contact"
              label={t('contact')}
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              autoComplete="username"
              error={contactError}
            />
            <TextField
              id="si-password"
              type="password"
              label={t('password')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
            {error && (
              <div className="err" role="alert">
                {error}
              </div>
            )}
            <MockHint>{tc('mockHint', { hint: t('signIn.mock') })}</MockHint>
            <div className="row fm-links">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => void sendCode()}
                disabled={busy}
              >
                {t('signIn.sendCode')}
              </button>
              <Link className="btn btn-ghost btn-sm" href={routes.forgotPassword}>
                {t('signIn.forgot')}
              </Link>
            </div>
          </div>
          <FormFoot>
            <Link className="btn btn-line" href={routes.join}>
              {t('signIn.create')}
            </Link>
            <button type="submit" className="btn btn-teal" disabled={busy}>
              {t('signIn.submit')}
            </button>
          </FormFoot>
        </FormSheet>
      </form>
    </FlowStep>
  );
}
