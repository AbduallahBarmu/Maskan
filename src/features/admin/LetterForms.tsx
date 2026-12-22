'use client';

import { useTranslations } from 'next-intl';
import { writeAction } from '@/server/actions/admin';
import { ActionForm } from './ActionForm';

/** Staff write to a member from her record, or to one side of a case. */
export function LetterForm({
  memberId,
  caseId,
  to,
}: {
  memberId?: string;
  caseId?: string;
  /** From a case: who it can go to, with her name. */
  to?: Array<{ value: 'reporter' | 'account'; name: string }>;
}) {
  const t = useTranslations('admin.letters');
  return (
    <ActionForm action={writeAction} hidden={{ memberId, case: caseId }} label={t('title')}>
      {to && (
        <div className="fld">
          <label htmlFor="letter-to">{t('to')}</label>
          <select id="letter-to" name="to" defaultValue="">
            <option value="" disabled>
              {t('choose')}
            </option>
            {to.map((o) => (
              <option key={o.value} value={o.value}>
                {t(`side.${o.value}`, { name: o.name })}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="fld">
        <label htmlFor="letter-text">{t('text')}</label>
        <textarea id="letter-text" name="text" maxLength={1000} />
        <p className="hint">{t('hint')}</p>
      </div>
      <button type="submit" className="btn btn-line btn-full">
        {t('send')}
      </button>
    </ActionForm>
  );
}
