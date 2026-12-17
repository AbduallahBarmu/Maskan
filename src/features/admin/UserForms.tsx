'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  deleteMemberAction,
  noteAction,
  sendDataAction,
  signOutAllAction,
  tierAction,
} from '@/server/actions/admin';
import { ActionForm } from './ActionForm';

export function TierForm({
  memberId,
  tier,
  verified,
}: {
  memberId: string;
  tier: string;
  verified: boolean;
}) {
  const t = useTranslations('admin.user');
  if (!verified) return <p className="hint">{t('tierNeedsId')}</p>;
  return (
    <ActionForm action={tierAction} hidden={{ memberId }} label={t('changeTier')}>
      <div className="fld">
        <label htmlFor="tier">{t('changeTier')}</label>
        <select id="tier" name="tier" defaultValue="keep">
          <option value="keep">{t('keep')}</option>
          {tier !== 'verified' && (
            <option value="verified">
              {tier === 'trusted' ? t('removeTrusted') : t('verified')}
            </option>
          )}
          {tier !== 'trusted' && <option value="trusted">{t('trusted')}</option>}
        </select>
      </div>
      <div className="fld">
        <label htmlFor="tier-reason">{t('tierReason')}</label>
        <input id="tier-reason" name="reason" maxLength={300} />
      </div>
      <button type="submit" className="btn btn-line">
        {t('saveTier')}
      </button>
    </ActionForm>
  );
}

export function NoteForm({ memberId }: { memberId: string }) {
  const t = useTranslations('admin.user');
  return (
    <ActionForm action={noteAction} hidden={{ memberId }} label={t('addNote')}>
      <div className="fld">
        <label htmlFor="note">{t('addNote')}</label>
        <textarea id="note" name="note" maxLength={1000} />
      </div>
      <button type="submit" className="btn btn-line">
        {t('saveNote')}
      </button>
    </ActionForm>
  );
}

export function SignOutAll({ memberId }: { memberId: string }) {
  const t = useTranslations('admin.user');
  return (
    <ActionForm action={signOutAllAction} hidden={{ memberId }}>
      <button type="submit" className="btn btn-line btn-full">
        {t('signOutAll')}
      </button>
    </ActionForm>
  );
}

/** Supervisors only, at her request: DELETE typed to confirm. */
export function DeleteMember({ memberId, name }: { memberId: string; name: string }) {
  const t = useTranslations('admin.user');
  const [typed, setTyped] = useState('');
  return (
    <details>
      <summary className="btn btn-ghost btn-full">{t('delete', { name })}</summary>
      <ActionForm action={deleteMemberAction} hidden={{ memberId }} label={t('delete', { name })}>
        <p className="hint">{t('deleteBody')}</p>
        <div className="fld">
          <label htmlFor="delete-confirm">{t('typeDelete')}</label>
          <input
            id="delete-confirm"
            name="confirm"
            autoComplete="off"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
        </div>
        <button type="submit" className="btn btn-danger" disabled={typed.trim() !== 'DELETE'}>
          {t('deleteSubmit')}
        </button>
      </ActionForm>
    </details>
  );
}

export function SendData({ memberId }: { memberId: string }) {
  const t = useTranslations('admin.user');
  return (
    <ActionForm action={sendDataAction} hidden={{ memberId }}>
      <button type="submit" className="btn btn-line btn-full">
        {t('export')}
      </button>
    </ActionForm>
  );
}
