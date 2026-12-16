'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  alertContactsAction,
  banAction,
  holdAction,
  liftHoldAction,
  toSupervisorAction,
} from '@/server/actions/admin';
import { ActionForm } from './ActionForm';

export function AlertForm({ id, name, back }: { id: string; name: string; back: string }) {
  const t = useTranslations('admin.alert');
  return (
    <ActionForm action={alertContactsAction} hidden={{ id }} label={t('title', { name })}>
      <label className="chk">
        <input type="checkbox" name="tellHer" defaultChecked />
        <span>{t('tellHer', { name })}</span>
      </label>
      <p className="hint">{t('logged')}</p>
      <div className="row">
        <button type="submit" className="btn btn-danger">
          {t('send')}
        </button>
        <Link className="btn btn-ghost" href={back}>
          {t('back')}
        </Link>
      </div>
    </ActionForm>
  );
}

export function HoldForm({
  memberId,
  caseId,
  back,
  defaultReason,
}: {
  memberId: string;
  caseId?: string;
  back: string;
  defaultReason: 'report' | 'suspectedMan' | 'fraud' | 'rules';
}) {
  const t = useTranslations('admin.hold');
  return (
    <ActionForm action={holdAction} hidden={{ memberId, case: caseId }} label={t('form')}>
      <fieldset className="fld" style={{ border: 0, padding: 0 }}>
        <legend className="lbl">{t('length')}</legend>
        {(['review', 'days7', 'days30'] as const).map((l) => (
          <label key={l} className="chk">
            <input type="radio" name="length" value={l} defaultChecked={l === 'review'} />
            <span>{t(`lengths.${l}`)}</span>
          </label>
        ))}
      </fieldset>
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
      </div>
      <label className="chk">
        <input type="checkbox" name="signOut" defaultChecked />
        <span>{t('signOut')}</span>
      </label>
      <label className="chk">
        <input type="checkbox" name="hideContent" defaultChecked />
        <span>{t('hide')}</span>
      </label>
      <div className="row">
        <button type="submit" className="btn btn-teal">
          {t('submit')}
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
}: {
  memberId: string;
  caseId?: string;
  back: string;
}) {
  const t = useTranslations('admin.ban');
  const [typed, setTyped] = useState('');
  return (
    <ActionForm action={banAction} hidden={{ memberId, case: caseId }} label={t('form')}>
      <div className="fld">
        <label htmlFor="ban-reason">{t('reason')}</label>
        <select id="ban-reason" name="reason" defaultValue="">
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
        <input type="checkbox" name="blockIdentity" defaultChecked />
        <span>{t('block')}</span>
      </label>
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

/** A moderator who opens Ban: hold now, and send the case to a supervisor. */
export function BanDenied({
  memberId,
  caseId,
  back,
}: {
  memberId: string;
  caseId?: string;
  back: string;
}) {
  const t = useTranslations('admin.ban');
  return (
    <div className="col">
      <div className="row">
        <Link
          className="btn btn-teal"
          href={`/admin/users/${memberId}/hold${caseId ? `?case=${caseId}` : ''}`}
        >
          {t('holdInstead')}
        </Link>
        {caseId && (
          <ActionForm action={toSupervisorAction} hidden={{ id: caseId }}>
            <button type="submit" className="btn btn-line">
              {t('toSupervisor')}
            </button>
          </ActionForm>
        )}
        <Link className="btn btn-ghost" href={back}>
          {t('back')}
        </Link>
      </div>
    </div>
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
