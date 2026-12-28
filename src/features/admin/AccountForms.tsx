'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Checkbox } from '@/components/Checkbox';
import { banAction, holdAction, liftHoldAction } from '@/server/actions/admin';
import { ActionForm } from './ActionForm';

export function HoldForm({
  memberId,
  caseId,
  back,
  defaultReason,
  defaultLength = 'review',
  canLong,
}: {
  memberId: string;
  caseId?: string;
  back: string;
  defaultReason: 'report' | 'suspectedMan' | 'fraud' | 'rules';
  defaultLength?: 'review' | 'days30';
  /** Admins hold for 30 days; a moderator holds now and asks an admin for it. */
  canLong: boolean;
}) {
  const t = useTranslations('admin.hold');
  const [length, setLength] = useState<string>(defaultLength);
  const asks = length === 'days30' && !canLong;
  return (
    <ActionForm action={holdAction} hidden={{ memberId, case: caseId }} label={t('form')}>
      <fieldset className="fld" style={{ border: 0, padding: 0 }}>
        <legend className="lbl">{t('length')}</legend>
        {(['review', 'days7', 'days30'] as const).map((l) => (
          <label key={l} className="chk">
            <input
              type="radio"
              name="length"
              value={l}
              checked={length === l}
              onChange={() => setLength(l)}
            />
            <span>{t(l === 'days30' && !canLong ? 'lengths.askDays30' : `lengths.${l}`)}</span>
          </label>
        ))}
      </fieldset>
      {asks && (
        <div className="fld">
          <label htmlFor="hold-note">{t('askNote')}</label>
          <textarea id="hold-note" name="note" maxLength={1000} />
          <p className="hint">{t('askHint')}</p>
        </div>
      )}
      <div className="fld">
        <label htmlFor="hold-reason">{t('reason')}</label>
        <select id="hold-reason" name="reason" defaultValue={defaultReason}>
          {(['report', 'suspectedMan', 'fraud', 'rules'] as const).map((r) => (
            <option key={r} value={r}>
              {t(`reasons.${r}`)}
            </option>
          ))}
        </select>
      </div>
      <div className="fld">
        <label htmlFor="hold-message">{t('message')}</label>
        <textarea
          id="hold-message"
          name="message"
          maxLength={1000}
          defaultValue={t('messageDefault')}
        />
        <p className="hint">{t('messageHint')}</p>
      </div>
      <label className="chk">
        <Checkbox name="signOut" defaultChecked />
        <span>{t('signOut')}</span>
      </label>
      <label className="chk">
        <Checkbox name="hideContent" defaultChecked />
        <span>{t('hide')}</span>
      </label>
      <div className="row">
        <button type="submit" className="btn btn-teal">
          {t(asks ? 'submitAsk' : 'submit')}
        </button>
        <Link className="btn btn-ghost" href={back}>
          {t('back')}
        </Link>
      </div>
      <p className="hint">{t('appeal')}</p>
    </ActionForm>
  );
}

export function BanForm({
  memberId,
  caseId,
  back,
  defaultReason = '',
}: {
  memberId: string;
  caseId?: string;
  back: string;
  /** The reason the moderator gave when she asked for the ban. */
  defaultReason?: string;
}) {
  const t = useTranslations('admin.ban');
  const [typed, setTyped] = useState('');
  return (
    <ActionForm action={banAction} hidden={{ memberId, case: caseId }} label={t('form')}>
      <div className="fld">
        <label htmlFor="ban-reason">{t('reason')}</label>
        <select id="ban-reason" name="reason" defaultValue={defaultReason}>
          <option value="" disabled>
            {t('choose')}
          </option>
          {(['man', 'fraud', 'safety', 'repeated'] as const).map((r) => (
            <option key={r} value={r}>
              {t(`reasons.${r}`)}
            </option>
          ))}
        </select>
      </div>
      <label className="chk">
        <Checkbox name="blockIdentity" defaultChecked />
        <span>{t('block')}</span>
      </label>
      <p className="hint">{t('blockHint')}</p>
      <div className="fld">
        <label htmlFor="ban-confirm">{t('type')}</label>
        <input
          id="ban-confirm"
          name="confirm"
          autoComplete="off"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
        />
      </div>
      <div className="row">
        <button type="submit" className="btn btn-danger" disabled={typed.trim() !== 'BAN'}>
          {t('submit')}
        </button>
        <Link className="btn btn-ghost" href={back}>
          {t('back')}
        </Link>
      </div>
    </ActionForm>
  );
}

export function LiftHoldForm({ memberId }: { memberId: string }) {
  const t = useTranslations('admin.user');
  return (
    <ActionForm action={liftHoldAction} hidden={{ memberId }} label={t('liftHold')}>
      <div className="fld">
        <label htmlFor="lift-reason">{t('liftReason')}</label>
        <input id="lift-reason" name="reason" maxLength={300} />
      </div>
      <button type="submit" className="btn btn-teal btn-full">
        {t('liftHold')}
      </button>
    </ActionForm>
  );
}
