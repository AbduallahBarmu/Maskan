'use client';

import { useTranslations } from 'next-intl';
import { Checkbox } from '@/components/Checkbox';
import { disputeAction } from '@/server/actions/admin';
import { ActionForm } from './ActionForm';

/** The outcome is recorded; money was paid directly to the host, so nothing is refunded here. */
export function DisputeForm({ id }: { id: string }) {
  const t = useTranslations('admin.dispute');
  return (
    <ActionForm action={disputeAction} hidden={{ id }} label={t('outcome')}>
      <fieldset className="fld" style={{ border: 0, padding: 0 }}>
        <legend className="lbl">{t('outcome')}</legend>
        {(['noRuleBroken', 'hostBroke', 'guestBroke'] as const).map((o) => (
          <label key={o} className="chk">
            <input type="radio" name="outcome" value={o} />
            <span>{t(`outcomes.${o}`)}</span>
          </label>
        ))}
      </fieldset>
      <label className="chk">
        <Checkbox name="incident" />
        <span>{t('incident')}</span>
      </label>
      <label className="chk">
        <Checkbox name="recheck" />
        <span>{t('recheck')}</span>
      </label>
      <div className="fld">
        <label htmlFor="dispute-message">{t('message')}</label>
        <textarea id="dispute-message" name="message" maxLength={1000} />
      </div>
      <button type="submit" className="btn btn-teal">
        {t('send')}
      </button>
    </ActionForm>
  );
}
