'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Checkbox } from '@/components/Checkbox';
import { FormFoot } from '@/components/FormFoot';
import { FormSheet } from '@/components/FormSheet';
import { TextField } from '@/components/TextField';
import {
  PASSWORD_MIN_LENGTH,
  validateSignUp,
  type JoinChoice,
  type SignUpErrors,
} from '@/lib/account-rules';
import { routes } from '@/lib/routes';
import { agreeToGuidelinesAction, chooseRolesAction, signUpAction } from '@/server/actions/auth';
import type { CodeSent } from '@/server/services/auth';
import { CodeForm } from './CodeForm';
import { Facts } from './Facts';
import { FlowStep } from './FlowStep';

/** Sign up is six steps: these four, then the ID check (5) and the profile (6). */
export const SIGN_UP_STEPS = 6;

type Step = 'account' | 'role' | 'code' | 'guidelines';

const guidelineItems = [
  { id: 'womenOnly', icon: 'users' },
  { id: 'idCheck', icon: 'shield' },
  { id: 'scanned', icon: 'chat' },
  { id: 'conduct', icon: 'flag' },
  { id: 'respect', icon: 'moon' },
] as const;

export function SignUpFlow() {
  const t = useTranslations('auth');
  const tc = useTranslations('common');
  const router = useRouter();

  const [step, setStep] = useState<Step>('account');
  const [contact, setContact] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [errors, setErrors] = useState<SignUpErrors>({});
  const [code, setCode] = useState<CodeSent | null>(null);
  const [choice, setChoice] = useState<JoinChoice | null>(null);
  const [choiceMissing, setChoiceMissing] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [agreeMissing, setAgreeMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function submitAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = { contact, password, displayName };
    const local = validateSignUp(input);
    setErrors(local);
    if (Object.keys(local).length > 0) return;
    setBusy(true);
    setFailed(false);
    try {
      const result = await signUpAction(input);
      if (result.ok) {
        setCode(result.code);
        setStep('role');
      } else {
        setErrors(result.errors);
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  async function submitRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!choice || !code) {
      setChoiceMissing(true);
      return;
    }
    setBusy(true);
    try {
      await chooseRolesAction(code.challengeId, choice);
      setStep('code');
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  async function submitGuidelines(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!agreed) {
      setAgreeMissing(true);
      return;
    }
    setBusy(true);
    try {
      await agreeToGuidelinesAction();
      router.push(routes.verify());
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  const contactError = {
    required: t('signUp.errors.contactRequired'),
    invalid: t('signUp.errors.contactInvalid'),
    taken: t('signUp.errors.contactTaken'),
  };

  if (step === 'account') {
    return (
      <FlowStep key="account" title={t('signUp.title')} step={{ current: 1, total: SIGN_UP_STEPS }}>
        <form className="fm" onSubmit={submitAccount} noValidate>
          <FormSheet>
            <div className="fm-col">
              <TextField
                id="su-contact"
                label={t('contact')}
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                autoComplete="username"
                error={errors.contact && contactError[errors.contact]}
              />
              <TextField
                id="su-password"
                type="password"
                label={t('password')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                hint={t('signUp.passwordHint', { min: PASSWORD_MIN_LENGTH })}
                error={
                  errors.password && t('signUp.errors.passwordShort', { min: PASSWORD_MIN_LENGTH })
                }
              />
              <TextField
                id="su-name"
                label={t('signUp.nameLabel')}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                autoComplete="given-name"
                hint={t('signUp.nameHint')}
                error={errors.displayName && t('signUp.errors.nameRequired')}
              />
              {failed && (
                <div className="err" role="alert">
                  {t('failed')}
                </div>
              )}
            </div>
            <FormFoot>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => router.push(routes.signIn)}
              >
                {t('signUp.haveAccount')}
              </button>
              <button type="submit" className="btn btn-teal" disabled={busy}>
                {tc('continue')}
              </button>
            </FormFoot>
          </FormSheet>
        </form>
        <p className="muted">{t('signUp.note')}</p>
      </FlowStep>
    );
  }

  if (step === 'role') {
    const choices: JoinChoice[] = ['travel', 'host', 'both'];
    return (
      <FlowStep key="role" title={t('role.title')} step={{ current: 2, total: SIGN_UP_STEPS }}>
        <form className="fm" onSubmit={submitRole} noValidate>
          <FormSheet>
            <div className="fm-col">
              <div className="col-s" role="group" aria-labelledby="role-label">
                <span className="lbl" id="role-label">
                  {t('role.label')}
                </span>
                <div className="row">
                  {choices.map((option) => (
                    <button
                      key={option}
                      type="button"
                      className={choice === option ? 'chip on' : 'chip'}
                      aria-pressed={choice === option}
                      onClick={() => {
                        setChoice(option);
                        setChoiceMissing(false);
                      }}
                    >
                      {t(`role.${option}`)}
                    </button>
                  ))}
                </div>
              </div>
              {choiceMissing && (
                <div className="err" role="alert">
                  {t('role.required')}
                </div>
              )}
              <p className="hint">{t('role.hint')}</p>
            </div>
            <FormFoot>
              <button type="submit" className="btn btn-teal" disabled={busy}>
                {tc('continue')}
              </button>
            </FormFoot>
          </FormSheet>
        </form>
      </FlowStep>
    );
  }

  if (step === 'code' && code) {
    return (
      <FlowStep key="code" title={t('code.title')} step={{ current: 3, total: SIGN_UP_STEPS }}>
        <CodeForm
          challengeId={code.challengeId}
          sentTo={code.sentTo}
          onVerified={() => setStep('guidelines')}
          onChangeContact={() => setStep('account')}
        />
      </FlowStep>
    );
  }

  return (
    <FlowStep
      key="guidelines"
      title={t('guidelines.title')}
      step={{ current: 4, total: SIGN_UP_STEPS }}
    >
      <form className="fm" onSubmit={submitGuidelines} noValidate>
        <FormSheet>
          <div className="fm-col">
            <Facts
              single
              items={guidelineItems.map((item) => ({
                icon: item.icon,
                text: t(`guidelines.items.${item.id}`),
              }))}
            />
            <label className="chk">
              <Checkbox
                checked={agreed}
                onChange={(e) => {
                  setAgreed(e.target.checked);
                  setAgreeMissing(false);
                }}
                aria-invalid={agreeMissing ? true : undefined}
              />
              <span>{t('guidelines.agree')}</span>
            </label>
            {agreeMissing && (
              <div className="err" role="alert">
                {t('guidelines.required')}
              </div>
            )}
          </div>
          <FormFoot>
            <button type="submit" className="btn btn-teal">
              {tc('continue')}
            </button>
          </FormFoot>
        </FormSheet>
      </form>
    </FlowStep>
  );
}
