'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { FlyButton } from '@/components/FlyButton';
import { FormFoot } from '@/components/FormFoot';
import { FormSheet } from '@/components/FormSheet';
import { TextField } from '@/components/TextField';
import { contactKind, PASSWORD_MIN_LENGTH } from '@/lib/account-rules';
import { routes } from '@/lib/routes';
import { resetPasswordAction, sendSignInCodeAction } from '@/server/actions/auth';
import type { CodeSent } from '@/server/services/auth';
import { CodeForm } from './CodeForm';
import { FlowStep } from './FlowStep';

type Step = 'contact' | 'code' | 'password' | 'done';

/** Email or phone, then the code, then a new password. */
export function ForgotPasswordFlow() {
  const t = useTranslations('auth');
  const [step, setStep] = useState<Step>('contact');
  const [contact, setContact] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState<CodeSent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function sendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!contactKind(contact)) {
      setError(
        contact.trim() ? t('signUp.errors.contactInvalid') : t('signUp.errors.contactRequired'),
      );
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const result = await sendSignInCodeAction(contact, 'reset');
      if ('error' in result) setError(t('signUp.errors.contactInvalid'));
      else {
        setCode(result);
        setStep('code');
      }
    } catch {
      setError(t('failed'));
    } finally {
      setBusy(false);
    }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!code) return setStep('contact');
    if (password.length < PASSWORD_MIN_LENGTH) {
      setError(t('signUp.errors.passwordShort', { min: PASSWORD_MIN_LENGTH }));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await resetPasswordAction(code.challengeId, password);
      if (result.ok) setStep('done');
      else if (result.error === 'tooShort') {
        setError(t('signUp.errors.passwordShort', { min: PASSWORD_MIN_LENGTH }));
      } else setStep('contact');
    } catch {
      setError(t('failed'));
    } finally {
      setBusy(false);
    }
  }

  if (step === 'code' && code) {
    return (
      <FlowStep key="code" title={t('code.title')}>
        <CodeForm
          challengeId={code.challengeId}
          sentTo={code.sentTo}
          onVerified={() => setStep('password')}
          onChangeContact={() => setStep('contact')}
        />
      </FlowStep>
    );
  }

  if (step === 'password') {
    return (
      <FlowStep key="password" title={t('forgot.newTitle')}>
        <form className="fm" onSubmit={savePassword} noValidate>
          <FormSheet>
            <div className="fm-col">
              <TextField
                id="fp-password"
                type="password"
                label={t('forgot.newLabel')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                hint={t('signUp.passwordHint', { min: PASSWORD_MIN_LENGTH })}
                error={error}
              />
            </div>
            <FormFoot>
              <button type="submit" className="btn btn-teal" disabled={busy}>
                {t('forgot.save')}
              </button>
            </FormFoot>
          </FormSheet>
        </form>
      </FlowStep>
    );
  }

  if (step === 'done') {
    return (
      <FlowStep key="done" title={t('forgot.newTitle')}>
        <section className="card" role="status">
          <p>{t('forgot.done')}</p>
          <Link className="btn btn-teal btn-full" href={routes.signIn}>
            {t('forgot.toSignIn')}
          </Link>
        </section>
      </FlowStep>
    );
  }

  return (
    <FlowStep key="contact" title={t('forgot.title')}>
      <form className="fm" onSubmit={sendCode} noValidate>
        <FormSheet>
          <div className="fm-col">
            <p>{t('forgot.body')}</p>
            <TextField
              id="fp-contact"
              label={t('contact')}
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              autoComplete="username"
              error={error}
            />
          </div>
          <FormFoot>
            <FlyButton label={t('forgot.send')} long disabled={busy} />
          </FormFoot>
        </FormSheet>
      </form>
    </FlowStep>
  );
}
